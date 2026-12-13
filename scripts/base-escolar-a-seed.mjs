#!/usr/bin/env node
// Convierte una base escolar JSON 1.0.0 (Registro Académico MEP) en SQL para Supabase.
//
// Uso:
//   node scripts/base-escolar-a-seed.mjs <base.json> [salida.sql] [--admin DOC-XXXX]
//
// - Solo para bases FICTICIAS de prueba: el resultado se guarda en el repo público.
//   Se niega a seguir si metadata.source no es "datos-de-prueba" o si algún correo
//   de docente no termina en .test.
// - Se puede ejecutar varias veces: "on conflict do nothing" y sin duplicar acciones
//   ni contactos.
// - Resuelve los IDs del Registro (id_externo) a uuid con joins; no fija uuids.
// - --admin marca a ese docente con es_admin = true (por defecto, el último docente).

import fs from 'node:fs';

const args = process.argv.slice(2);
const adminIdx = args.indexOf('--admin');
let adminId = null;
if (adminIdx >= 0) { adminId = args[adminIdx + 1]; args.splice(adminIdx, 2); }
const [entrada, salida = 'supabase/seed.sql'] = args;
if (!entrada) { console.error('Uso: node scripts/base-escolar-a-seed.mjs <base.json> [salida.sql] [--admin DOC-XXXX]'); process.exit(1); }

const base = JSON.parse(fs.readFileSync(entrada, 'utf8'));
if (base.schemaVersion !== '1.0.0') throw new Error(`schemaVersion ${base.schemaVersion}; se esperaba 1.0.0`);
if (base.metadata?.source !== 'datos-de-prueba') throw new Error('metadata.source no es "datos-de-prueba": no se genera seed de una base que podría ser real.');
const docentes = base.teachers ?? [];
const noTest = docentes.filter(t => !String(t.email ?? '').toLowerCase().endsWith('.test'));
if (noTest.length) throw new Error(`Hay ${noTest.length} docentes con correo que no termina en .test: no se genera seed.`);
adminId ??= docentes.at(-1)?.id;
if (!docentes.some(t => t.id === adminId)) throw new Error(`No existe el docente ${adminId}`);
const inst = base.institution;

// ---------- utilidades SQL ----------
const t = v => `'${String(v ?? '').replace(/'/g, "''")}'`;                 // texto ('' si falta)
const q = v => (v === null || v === undefined || v === '') ? 'null' : t(v); // texto o null
const f = v => `${q(v)}::date`;                                             // fecha o null, tipada
const n = v => (v === null || v === undefined || v === '') ? 'null::int' : `${Number(v)}`;
const b = v => (v ? 'true' : 'false');
const filas = rows => rows.map(r => `(${r.join(',')})`).join(',\n');
const I = `join public.instituciones i on i.id_externo = ${t(inst.id)}`;
const J = (alias, tabla, col) => `join public.${tabla} ${alias} on ${alias}.institucion_id = i.id and ${alias}.id_externo = v.${col}`;
const LJ = (alias, tabla, col) => `left ${J(alias, tabla, col)}`;

const partes = [`-- Datos de prueba FICTICIOS para Boletas ATO web.
-- Generado por scripts/base-escolar-a-seed.mjs desde ${entrada.split(/[\\/]/).pop()}
-- Base: ${inst.id}. ${base.metadata?.description ?? ''}
-- Conteos esperados: ${JSON.stringify(base.metadata?.counts ?? {})}
-- Administrador de prueba: ${adminId}
-- Se puede ejecutar varias veces.
`];
const add = (titulo, sql) => partes.push(`-- ${titulo}\n${sql}\n`);

add('Institución', `insert into public.instituciones (id_externo,nombre,tipo,direccion_regional,circuito,provincia,canton,telefono,correo,estado) values
(${[inst.id, inst.name, inst.type, inst.regionalDirectorate, inst.circuit, inst.province, inst.canton, inst.phone, inst.email, inst.status ?? 'active'].map(t).join(',')})
on conflict (id_externo) do nothing;`);

add('Años lectivos', `insert into public.anios_lectivos (institucion_id,id_externo,anio,nombre,fecha_inicio,fecha_fin,estado)
select i.id,v.* from (values
${filas((base.academicYears ?? []).map(a => [t(a.id), n(a.year), t(a.name), f(a.startDate), f(a.endDate), t(a.status ?? 'active')]))}
) v(id_externo,anio,nombre,fecha_inicio,fecha_fin,estado) ${I}
on conflict (institucion_id,id_externo) do nothing;`);

add('Niveles', `insert into public.niveles (institucion_id,id_externo,nombre,nivel,orden,estado)
select i.id,v.* from (values
${filas((base.grades ?? []).map(g => [t(g.id), t(g.name), n(g.level), n(g.order ?? 0), t(g.status ?? 'active')]))}
) v(id_externo,nombre,nivel,orden,estado) ${I}
on conflict (institucion_id,id_externo) do nothing;`);

add('Docentes', `insert into public.docentes (institucion_id,id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,correo,rol,es_admin,estado)
select i.id,v.* from (values
${filas(docentes.map(d => [t(d.id), t(d.officialId), t(d.firstName), t(d.lastName1), t(d.lastName2), t(d.fullName), t(String(d.email).toLowerCase()), t(d.role ?? 'profesor_guia'), b(d.id === adminId), t(d.status ?? 'active')]))}
) v(id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,correo,rol,es_admin,estado) ${I}
on conflict (institucion_id,id_externo) do nothing;`);

add('Secciones', `insert into public.secciones (institucion_id,anio_lectivo_id,nivel_id,id_externo,nombre,docente_guia_id,capacidad,estado)
select i.id,a.id,g.id,v.id_externo,v.nombre,d.id,v.capacidad,v.estado from (values
${filas((base.sections ?? []).map(s => [t(s.id), t(s.academicYearId), t(s.gradeId), t(s.name), q(s.guideTeacherId), n(s.capacity), t(s.status ?? 'active')]))}
) v(id_externo,anio,nivel,nombre,guia,capacidad,estado) ${I}
${J('a', 'anios_lectivos', 'anio')}
${J('g', 'niveles', 'nivel')}
${LJ('d', 'docentes', 'guia')}
on conflict (institucion_id,id_externo) do nothing;`);

add('Docente guía también en docente_seccion', `insert into public.docente_seccion (docente_id,seccion_id,rol)
select s.docente_guia_id,s.id,'guia' from public.secciones s ${I.replace('join', 'join').replace('on i.', 'on s.institucion_id = i.id and i.')}
where s.docente_guia_id is not null
on conflict do nothing;`);

add('Estudiantes', `insert into public.estudiantes (institucion_id,id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,fecha_nacimiento,genero,estado)
select i.id,v.* from (values
${filas((base.students ?? []).map(e => [t(e.id), t(e.officialId), t(e.firstName), t(e.lastName1), t(e.lastName2), t(e.fullName), f(e.birthDate), t(e.gender), t(e.status ?? 'active')]))}
) v(id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,fecha_nacimiento,genero,estado) ${I}
on conflict (institucion_id,id_externo) do nothing;`);

add('Matrículas', `insert into public.matriculas (institucion_id,id_externo,estudiante_id,anio_lectivo_id,nivel_id,seccion_id,fecha_inicio,fecha_fin,vigente,estado)
select i.id,v.id_externo,e.id,a.id,g.id,s.id,v.fecha_inicio,v.fecha_fin,v.vigente,v.estado from (values
${filas((base.enrollments ?? []).map(m => [t(m.id), t(m.studentId), t(m.academicYearId), t(m.gradeId), t(m.sectionId), f(m.startDate), f(m.endDate), b(m.isCurrent), t(m.status ?? 'active')]))}
) v(id_externo,est,anio,nivel,sec,fecha_inicio,fecha_fin,vigente,estado) ${I}
${J('e', 'estudiantes', 'est')}
${J('a', 'anios_lectivos', 'anio')}
${J('g', 'niveles', 'nivel')}
${J('s', 'secciones', 'sec')}
on conflict (institucion_id,id_externo) do nothing;`);

const boletas = base.modules?.ato?.boletas ?? [];
if (boletas.length) {
  add('Boletas ATO', `insert into public.boletas (institucion_id,id_externo,estudiante_id,seccion_id,fecha_registro,estado,observaciones,fecha_activacion,fecha_cierre)
select i.id,v.id_externo,e.id,s.id,v.fecha_registro,v.estado,v.observaciones,v.fecha_activacion,v.fecha_cierre from (values
${filas(boletas.map(x => [t(x.id), t(x.studentId), t(x.sectionId), f(x.fechaRegistro), t(x.estado ?? 'Activada'), t(x.observaciones), f(x.fechaActivacion), f(x.fechaCierre)]))}
) v(id_externo,est,sec,fecha_registro,estado,observaciones,fecha_activacion,fecha_cierre) ${I}
${J('e', 'estudiantes', 'est')}
${J('s', 'secciones', 'sec')}
on conflict (institucion_id,id_externo) do nothing;`);

  const alertas = boletas.flatMap(x => [...new Set(x.alertas ?? [])].map(c => [t(x.id), n(c)]));
  if (alertas.length) add('Alertas de cada boleta', `insert into public.boleta_alertas (boleta_id,codigo)
select bo.id,v.codigo from (values
${filas(alertas)}
) v(boleta,codigo) ${I}
${J('bo', 'boletas', 'boleta')}
on conflict do nothing;`);

  const acciones = boletas.flatMap(x => (x.acciones ?? []).map((a, k) => [t(x.id), n(k), t(a.accion), f(a.fechaInicio), f(a.fechaFinal), t(a.responsable), t(a.observaciones), t(a.institucionReferida)]));
  if (acciones.length) add('Plan de acciones (no se duplica al repetir)', `insert into public.plan_acciones (boleta_id,orden,accion,fecha_inicio,fecha_final,responsable,observaciones,institucion_referida)
select bo.id,v.orden,v.accion,v.fecha_inicio,v.fecha_final,v.responsable,v.observaciones,v.institucion_referida from (values
${filas(acciones)}
) v(boleta,orden,accion,fecha_inicio,fecha_final,responsable,observaciones,institucion_referida) ${I}
${J('bo', 'boletas', 'boleta')}
where not exists (select 1 from public.plan_acciones p where p.boleta_id = bo.id and p.orden = v.orden);`);

  const contactos = boletas.flatMap(x => (x.contactos ?? []).map((c, k) => [t(x.id), n(k), f(c.fecha), t(c.viaContacto), t(c.personaContactada), t(c.comentarios)]));
  if (contactos.length) add('Contactos con la familia (no se duplican al repetir)', `insert into public.contactos_familia (boleta_id,orden,fecha,via_contacto,persona_contactada,comentarios)
select bo.id,v.orden,v.fecha,v.via_contacto,v.persona_contactada,v.comentarios from (values
${filas(contactos)}
) v(boleta,orden,fecha,via_contacto,persona_contactada,comentarios) ${I}
${J('bo', 'boletas', 'boleta')}
where not exists (select 1 from public.contactos_familia c where c.boleta_id = bo.id and c.orden = v.orden);`);
}

const sql = partes.join('\n');
fs.writeFileSync(salida, sql);
console.log(`Escrito ${salida}: ${sql.length} caracteres. Admin: ${adminId}.`);
