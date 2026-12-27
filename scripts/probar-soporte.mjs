// @skill: supabase-migracion-probada
// Pruebas del panel de soporte (fase 1) en PGlite con los datos ficticios del seed.
// Uso (fuera del repo): mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-soporte.mjs . && node probar-soporte.mjs <repo> <catalogo_materias_por_nivel_v1.2.json>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const [repo, catalogo] = process.argv.slice(2);
const dirMig = `${repo}/supabase/migrations`, seed = `${repo}/supabase/seed.sql`;
const db = new PGlite();
let ok = 0, mal = 0;
const t = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('  ✓', nombre); } else { mal++; console.log('  ✗', nombre, extra); } };

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth; create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
  grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
  create function public.rls_auto_enable() returns void language sql as $$ select $$;
`);
const migs = fs.readdirSync(dirMig).filter(f => f.endsWith('.sql')).sort();
for (const f of migs) await db.exec(fs.readFileSync(path.join(dirMig, f), 'utf8'));
await db.exec(fs.readFileSync(seed, 'utf8'));
console.log(`Migraciones: ${migs.length}; seed cargado.`);

const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const uid = {};
for (const n of ['01', '02', '03', '04', '05', '25']) {
  uid['d' + n] = `aaaaaaaa-0000-0000-0000-0000000000${n}`;
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid['d' + n], `docente${n}@colegio-prueba.test`]);
}
uid.adm = uid.d25;
async function como(quien, sql, p = []) {
  await db.exec('reset role');
  if (quien === 'anon') await db.exec('set role anon');
  else { await db.exec('set role authenticated'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid[quien]]); }
  try { const r = await db.query(sql, p); return { rows: r.rows }; }
  catch (e) { return { error: e.message, code: e.code }; }
  finally { await db.exec('reset role'); }
}
const id = async (sql, p) => (await q1(sql, p))?.id;
const doc = n => id(`select id from docentes where correo = $1`, [`docente${n}@colegio-prueba.test`]);
const sec = n => id(`select id from secciones where id_externo = $1`, [`SEC-2026-${n}`]);

// Perfiles: d02 y d05 auxiliares; d03 administrativo (sin casilla de auxiliar); d01 y d04 docentes.
await db.exec(`update docentes set es_auxiliar = true where correo in ('docente02@colegio-prueba.test', 'docente05@colegio-prueba.test');
               update docentes set tipo_personal = 'administrativo' where correo = 'docente03@colegio-prueba.test';`);
const [D01, D04, D02] = [await doc('01'), await doc('04'), await doc('02')];
const [S71, S72, S73, S74] = [await sec('07-1'), await sec('07-2'), await sec('07-3'), await sec('07-4')];

// Otro colegio (para revisar que no se cruzan).
await db.exec(`insert into instituciones (id_externo, nombre) values ('COL-OTRO', 'Otro colegio');
  insert into anios_lectivos (institucion_id, id_externo, anio, nombre) select id, 'AY-2026', 2026, '2026' from instituciones where id_externo = 'COL-OTRO';
  insert into niveles (institucion_id, id_externo, nombre, nivel, orden) select id, 'GRD-07', 'Sétimo', 7, 1 from instituciones where id_externo = 'COL-OTRO';
  insert into docentes (institucion_id, id_externo, nombre, nombre_completo, correo) select id, 'DOC-X', 'Ajeno', 'Docente Ajeno', 'ajeno@otro.test' from instituciones where id_externo = 'COL-OTRO';
  insert into secciones (institucion_id, anio_lectivo_id, nivel_id, id_externo, nombre)
    select i.id, a.id, n.id, 'SEC-X', '7-X' from instituciones i join anios_lectivos a on a.institucion_id = i.id join niveles n on n.institucion_id = i.id where i.id_externo = 'COL-OTRO';`);
const DX = await id(`select id from docentes where correo = 'ajeno@otro.test'`);
const SX = await id(`select id from secciones where id_externo = 'SEC-X'`);

// Catálogo y bloques del colegio (como en probar-asistencia).
let r = await como('adm', `select public.importar_catalogo($1::jsonb, true) r`, [fs.readFileSync(catalogo, 'utf8')]);
t('catálogo cargado por el admin', !r.error, JSON.stringify(r));

// ---- Columnas nuevas no cambian lo existente ----
t('todos los docentes quedan como tipo «docente» salvo el administrativo de prueba',
  (await q1(`select count(*) filter (where tipo_personal = 'docente')::int d, count(*) filter (where tipo_personal = 'administrativo')::int a from docentes`)).a === 1);

// ---- Quién entra ----
for (const f of ['soporte_docentes()', 'soporte_secciones()', 'soporte_materias()']) {
  r = await como('d01', `select * from public.${f}`);
  t(`docente sin permiso: ${f} rechazado (42501)`, r.code === '42501', JSON.stringify(r));
}
r = await como('anon', 'select * from public.soporte_docentes()');
t('anon no ejecuta funciones de soporte', !!r.error);
r = await como('d02', 'select * from public.soporte_docentes()');
t('auxiliar ve el personal del colegio (25, sin el otro colegio)', r.rows?.length === 25 && !r.rows.some(x => x.id === DX), JSON.stringify(r).slice(0, 200));
r = await como('d03', 'select * from public.soporte_docentes()');
t('administrativo ve el personal del colegio', r.rows?.length === 25, JSON.stringify(r).slice(0, 200));
r = await como('adm', 'select * from public.soporte_secciones()');
t('admin ve las 25 secciones del colegio', r.rows?.length === 25);

// ---- Materias ----
const crear = (q, p) => como(q, 'select public.soporte_crear_materia($1::jsonb) id', [JSON.stringify(p)]);
r = await crear('d02', { codigo: 'sop_mat', nombre: 'Matemática de soporte' });
const MAT = r.rows?.[0]?.id;
t('auxiliar crea una materia (código en mayúsculas)', !!MAT && (await q1('select codigo, creado_por from materias where id = $1', [MAT])).codigo === 'SOP_MAT', JSON.stringify(r));
t('queda anotado quién la creó', (await q1('select creado_por from materias where id = $1', [MAT])).creado_por === D02);
r = await crear('d03', { codigo: 'SOP_MAT', nombre: 'Repetida' });
t('código repetido rechazado', !!r.error && /Ya existe/.test(r.error), JSON.stringify(r));
r = await crear('d03', { codigo: 'MAL CÓDIGO', nombre: 'x' });
t('código inválido rechazado', !!r.error, JSON.stringify(r));
r = await crear('d03', { codigo: 'SOP_FAE', nombre: 'Apoyo de soporte', tipo: 'apoyo', materia_principal_id: MAT });
const FAE = r.rows?.[0]?.id;
t('administrativo crea una materia de apoyo con su principal', !!FAE, JSON.stringify(r));
r = await crear('d02', { codigo: 'SOP_X', nombre: 'Apoyo de un apoyo', materia_principal_id: FAE });
t('no se crea una materia de apoyo de otra de apoyo', !!r.error, JSON.stringify(r));
r = await crear('d01', { codigo: 'SOP_Y', nombre: 'x' });
t('docente sin permiso no crea materias', r.code === '42501');
r = await como('d02', `select public.soporte_editar_materia($1, '{"materia_principal_id": "${FAE}"}'::jsonb)`, [MAT]);
t('una materia principal de otras no puede volverse de apoyo', !!r.error, JSON.stringify(r));
r = await como('d02', `select public.soporte_editar_materia($1, '{"nombre": "Matemática S"}'::jsonb)`, [MAT]);
t('editar el nombre', !r.error && (await q1('select nombre from materias where id = $1', [MAT])).nombre === 'Matemática S', JSON.stringify(r));
r = await como('d02', 'select * from public.soporte_materias()');
t('lista de materias del colegio con las nuevas', r.rows?.some(m => m.codigo === 'SOP_FAE' && m.materia_principal === 'Matemática S'));

// ---- Asignar materias ----
const asignar = (q, d, s, m, si) => como(q, 'select public.soporte_asignar_materia($1, $2, $3, $4) id', [d, s, m, si]);
const veSecciones = async q => (await como(q, 'select id from secciones')).rows?.map(x => x.id) ?? [];
t('antes: docente01 no ve la sección 7-3', !(await veSecciones('d01')).includes(S73));
r = await asignar('d02', D01, S73, MAT, true);
const A1 = r.rows?.[0]?.id;
t('auxiliar asigna una materia a docente01 en 7-3', !!A1, JSON.stringify(r));
const a1 = await q1('select activa, asignado_por from asignaciones where id = $1', [A1]);
t('la asignación queda activa y con quién la hizo', a1?.activa && a1.asignado_por === D02);
t('asignar la materia también asigna la sección', !!(await q1(`select 1 x from docente_seccion where docente_id = $1 and seccion_id = $2 and rol = 'docente'`, [D01, S73])));
t('docente01 ahora ve 7-3 y sus estudiantes', (await veSecciones('d01')).includes(S73)
  && (await como('d01', 'select count(*)::int n from matriculas where seccion_id = $1', [S73])).rows?.[0]?.n > 0);
r = await como('d01', 'select * from public.mis_asignaciones()');
t('docente01 ve la materia en su asistencia', r.rows?.some(a => a.id === A1), JSON.stringify(r).slice(0, 200));
r = await como('d01', `select public.abrir_sesion($1, '2026-11-02', 1, 2) id`, [A1]);
const SES = r.rows?.[0]?.id;
t('docente01 puede pasar lista de la materia asignada', !!SES, JSON.stringify(r));
r = await asignar('d02', D01, S73, MAT, true);
t('asignar dos veces no duplica', !r.error && (await q1('select count(*)::int n from asignaciones where docente_id = $1 and seccion_id = $2', [D01, S73])).n === 1);
r = await asignar('d02', DX, S73, MAT, true);
t('no asigna a un docente de otro colegio', !!r.error, JSON.stringify(r));
r = await asignar('d02', D01, SX, MAT, true);
t('no asigna en una sección de otro colegio', !!r.error, JSON.stringify(r));
r = await asignar('d01', D04, S74, MAT, true);
t('un docente sin permiso no asigna materias', r.code === '42501');
r = await como('d01', `insert into asignaciones (institucion_id, docente_id, seccion_id, materia_id) select institucion_id, $1, $2, $3 from secciones where id = $2`, [D04, S71, MAT]);
t('nadie escribe directo en asignaciones', !!r.error);

// ---- Secciones sueltas ----
const asigSec = (q, d, s, si) => como(q, 'select public.soporte_asignar_seccion($1, $2, $3)', [d, s, si]);
r = await asigSec('d03', D01, S72, true);
t('administrativo asigna una sección sin materia', !r.error && (await veSecciones('d01')).includes(S72), JSON.stringify(r));
r = await asigSec('d03', D01, S73, false);
t('no quita una sección donde aún tiene materias', !!r.error && /materia/.test(r.error), JSON.stringify(r));
r = await asigSec('d03', D04, S74, false);
t('no le quita la sección guía a su guía', !!r.error && /guía/.test(r.error), JSON.stringify(r));
r = await asigSec('d03', D01, S72, false);
t('quita una sección sin materias', !r.error && !(await veSecciones('d01')).includes(S72), JSON.stringify(r));
r = await como('adm', 'select * from public.soporte_asignaciones_docente($1)', [D01]);
t('resumen de secciones y materias de docente01 (7-1 guía, 7-3 con 1 materia)',
  r.rows?.length === 2 && r.rows.find(x => x.seccion_id === S71)?.es_guia && r.rows.find(x => x.seccion_id === S73)?.materias?.length === 1, JSON.stringify(r));

// ---- Quitar materias ----
r = await como('d02', `select public.soporte_editar_materia($1, '{"activo": false}'::jsonb)`, [MAT]);
t('no se desactiva una materia que está asignada', !!r.error, JSON.stringify(r));
r = await asignar('d02', D01, S73, MAT, false);
t('quitar una materia con sesiones la deja inactiva', !r.error && (await q1('select activa from asignaciones where id = $1', [A1]))?.activa === false, JSON.stringify(r));
t('la sesión de asistencia se conserva', !!(await q1('select 1 x from asistencia_sesiones where id = $1', [SES])));
t('era su última materia en 7-3: se le quita la sección', !(await q1(`select 1 x from docente_seccion where docente_id = $1 and seccion_id = $2`, [D01, S73])));
r = await asignar('d02', D04, S74, FAE, true);
const A2 = r.rows?.[0]?.id;
r = await asignar('d02', D04, S74, FAE, false);
t('quitar una materia sin sesiones la borra', !r.error && !(await q1('select 1 x from asignaciones where id = $1', [A2])), JSON.stringify(r));
t('al guía no se le quita su sección guía', !!(await q1(`select 1 x from docente_seccion where docente_id = $1 and seccion_id = $2`, [D04, S74])));
r = await asignar('d02', D04, S74, MAT, false);
t('quitar una materia que no tiene da error claro', !!r.error && /no tiene/.test(r.error), JSON.stringify(r));

// ---- Secciones que sigo (filtro, no permiso) ----
const huella = async q => JSON.stringify([
  (await como(q, 'select count(*)::int n from boletas')).rows?.[0]?.n,
  (await como(q, 'select count(*)::int n from estudiantes')).rows?.[0]?.n,
  (await como(q, 'select count(*)::int n from secciones')).rows?.[0]?.n,
  (await como(q, 'select count(*)::int n from incidencias')).rows?.[0]?.n]);
const antes02 = await huella('d02'), antes03 = await huella('d03');
r = await como('d02', 'select public.soporte_secciones_elegir($1::uuid[], true) n', [[S71, S72, S74]]);
t('auxiliar elige 3 secciones', r.rows?.[0]?.n === 3, JSON.stringify(r));
r = await como('d02', 'select public.soporte_secciones_elegir($1::uuid[], true) n', [[S71]]);
t('elegir otra vez no duplica', r.rows?.[0]?.n === 0);
r = await como('d03', 'select public.soporte_secciones_elegir($1::uuid[], true) n', [[S73]]);
r = await como('d02', 'select public.soporte_secciones_elegir($1::uuid[], true) n', [[SX]]);
t('no elige secciones de otro colegio', !!r.error);
r = await como('d02', 'select * from public.soporte_secciones()');
t('soporte_secciones marca las que sigue', r.rows?.filter(x => x.sigo).length === 3);
r = await como('d02', 'select * from soporte_secciones');
t('cada auxiliar lee solo sus filas', r.rows?.length === 3 && r.rows.every(x => x.docente_id === D02));
r = await como('d05', 'select count(*)::int n from soporte_secciones');
t('otro auxiliar no ve las secciones del primero', r.rows?.[0]?.n === 0);
t('elegir secciones no abre boletas, estudiantes, secciones ni incidencias nuevas',
  antes02 === await huella('d02') && antes03 === await huella('d03'), `${antes02} / ${await huella('d02')}`);
r = await como('d02', 'insert into soporte_secciones (institucion_id, docente_id, seccion_id) select institucion_id, $1, id from secciones where id = $2', [D02, S73]);
t('nadie escribe directo en soporte_secciones', !!r.error);
r = await como('d02', 'select public.soporte_secciones_elegir($1::uuid[], false) n', [[S74]]);
t('desmarcar una sección', r.rows?.[0]?.n === 1);

// ---- Asistencia por sección ----
await asignar('adm', D04, S73, MAT, true);
r = await como('d02', 'select * from public.soporte_asistencia_seccion($1)', [S73]);
t('auxiliar ve las materias activas de 7-3 de cualquier docente',
  r.rows?.length === 1 && r.rows[0].mia === false, JSON.stringify(r).slice(0, 300));
r = await como('d01', 'select * from public.soporte_asistencia_seccion($1)', [S73]);
t('docente sin permiso no ve la asistencia por sección', r.code === '42501');
r = await como('d02', 'select * from public.soporte_asistencia_seccion($1)', [SX]);
t('no ve secciones de otro colegio', !!r.error);

// ---- Lo existente sigue igual ----
r = await como('d04', 'select * from public.secciones_para_elegir()');
t('secciones_para_elegir sigue mostrando las secciones (solo lectura)', r.rows?.length === 25);

// ---- Fase 4: los docentes ya no eligen secciones ni materias ----
r = await como('d04', 'select public.asignar_materia($1, $2, true) id', [S74, MAT]);
t('un docente no toma materias por su cuenta', r.code === '42501' && /soporte/.test(r.error), JSON.stringify(r));
r = await como('d01', 'select public.elegir_seccion($1, true)', [S72]);
t('un docente no elige secciones por su cuenta', r.code === '42501' && /soporte/.test(r.error), JSON.stringify(r));
r = await como('d01', 'select public.elegir_seccion($1, false)', [S73]);
t('tampoco se quita secciones por su cuenta', r.code === '42501');
r = await como('d02', 'select public.elegir_seccion($1, true)', [S73]);
t('un auxiliar sí puede tomar una sección para sí', !r.error, JSON.stringify(r));
r = await como('d02', 'select public.asignar_materia($1, $2, true) id', [S73, MAT]);
t('un auxiliar sí puede tomar una materia para sí', !!r.rows?.[0]?.id, JSON.stringify(r));
t('lo que el docente ya tenía se conserva', !!(await q1(`select 1 x from docente_seccion where docente_id = $1 and seccion_id = $2`, [D04, S74])));

// ---- Fase 5: el respaldo incluye las secciones que sigue soporte ----
await db.exec(`update docentes set puede_respaldar = true where correo = 'docente02@colegio-prueba.test'`);
r = await como('d02', 'select public.respaldo_completo() txt');
const resp = r.rows?.[0]?.txt ? JSON.parse(r.rows[0].txt) : null;
t('respaldo_completo trae soporte_secciones', Array.isArray(resp?.tablas?.soporte_secciones) && resp.tablas.soporte_secciones.length === (await q1('select count(*)::int n from soporte_secciones')).n, JSON.stringify(r).slice(0, 200));
t('respaldo trae quién asignó y tipo_personal', resp?.tablas?.asignaciones?.some(a => a.asignado_por) && resp?.tablas?.docentes?.some(d => d.tipo_personal === 'administrativo'));
const sinRls = await q1(`select count(*)::int n from pg_tables t join pg_class c on c.relname = t.tablename
  join pg_namespace s on s.oid = c.relnamespace and s.nspname = 'public' where t.schemaname = 'public' and not c.relrowsecurity`);
t('todas las tablas públicas con RLS', sinRls.n === 0);

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
