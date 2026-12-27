#!/usr/bin/env node
// @skill: supabase-respaldo-y-restauracion
// Convierte un respaldo completo (respaldo-boletas-ATO-*.json, botón "Bitácora y respaldo")
// en un archivo SQL que vuelve a cargar todos los datos del colegio en una base de Supabase.
//
// Uso:
//   node scripts/restaurar-respaldo.mjs <respaldo.json> [salida.sql]
//
// Antes de ejecutar el SQL:
//   1. La base de destino debe tener TODAS las migraciones de supabase/migrations aplicadas.
//   2. El colegio no debe existir en esa base (se restaura en un proyecto nuevo o vacío).
// Después:
//   3. Crear en Supabase Auth el usuario del administrador (su mismo correo): el disparador lo vincula
//      a su fila de docentes. Desde /admin se vuelven a crear las cuentas de los demás docentes.
//
// El SQL corre en una sola transacción: si algo falla, no queda nada a medias.
// Conserva los mismos id (uuid), así las relaciones quedan iguales.
// Contiene datos personales: nunca guardar el .json ni el .sql dentro del repositorio.

import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Orden de carga (respeta las claves foráneas).
const ORDEN = [
  'instituciones', 'anios_lectivos', 'niveles', 'docentes', 'secciones', 'docente_seccion',
  'estudiantes', 'matriculas', 'boletas', 'boleta_alertas', 'plan_acciones', 'contactos_familia', 'bitacoras_ato',
  // Catálogo y asistencia (2026-12-15). Si el respaldo es anterior, vienen vacías y se omiten.
  'materias', 'plan_estudios', 'bloques_horario', 'asignaciones', 'asignacion_estudiantes',
  'asistencia_sesiones', 'asistencia_lista', 'asistencia_excepciones', 'asistencia_historial',
  'asistencia_avisos', 'asistencia_ato_disparos', 'asistencia_ajustes', 'asistencia_justif_docente',
  // Encargados y buzón (2026-12-15). La cuenta (auth_user_id) no viaja: se vuelve a vincular al entrar.
  'encargados', 'encargado_estudiante', 'buzon_ajustes',
  // Mensajes predeterminados del colegio (2026-12-17): antes de los mensajes que los usan.
  // El catálogo general viene en la migración con ids fijos.
  'buzon_plantillas', 'buzon_plantilla_versiones',
  'buzon_hilos', 'buzon_mensajes',
  // Difusiones a secciones (2026-12-17).
  'buzon_difusiones', 'buzon_difusion_secciones', 'buzon_difusion_destinos',
  // Incidencias (2026-12-16). El catálogo faltas_reac viene en la migración, como ato_indicadores.
  'incidencias',
  // Secciones que sigue cada persona de soporte (2026-12-19).
  'soporte_secciones',
];

function fallar(msg) { console.error(`\nERROR: ${msg}\n`); process.exit(1); }

const [entrada, salidaArg] = process.argv.slice(2);
if (!entrada) fallar('Uso: node scripts/restaurar-respaldo.mjs <respaldo.json> [salida.sql]');
if (!fs.existsSync(entrada)) fallar(`No encontré ${entrada}`);

const bytes = fs.readFileSync(entrada);
const sha = createHash('sha256').update(bytes).digest('hex');
let r;
try { r = JSON.parse(bytes.toString('utf8')); } catch { fallar('El archivo no es un JSON válido.'); }
if (r?.formato !== 'respaldo-boletas-ato') fallar('Este archivo no es un respaldo completo de Boletas ATO (formato distinto).');
if (r.version !== '1.0') fallar(`Versión de respaldo ${r.version} no soportada por este script (espera 1.0).`);
const t = r.tablas ?? {};
const inst = t.instituciones?.[0];
if (!inst?.id || t.instituciones.length !== 1) fallar('El respaldo debe traer exactamente un colegio.');
if (!/^[0-9a-f-]{36}$/i.test(inst.id)) fallar('El id del colegio no es un uuid válido.');

const salida = path.resolve(salidaArg ?? entrada.replace(/\.json$/i, '') + '.restaurar.sql');

// Nunca escribir datos reales dentro de un repositorio git.
function dentroDeRepo(p) {
  let d = path.dirname(p);
  for (;;) {
    if (fs.existsSync(path.join(d, '.git'))) return d;
    const arriba = path.dirname(d); if (arriba === d) return null; d = arriba;
  }
}
const repo = dentroDeRepo(salida);
if (repo) fallar(`La salida quedaría dentro del repositorio ${repo}. Elige una carpeta fuera del repo (por ejemplo la carpeta "respaldos").`);

const etiqueta = `$r${randomBytes(6).toString('hex')}$`;
const lit = (v) => {
  const s = JSON.stringify(v);
  if (s.includes(etiqueta)) fallar('Etiqueta de texto repetida en los datos; vuelve a ejecutar.');
  return `${etiqueta}${s}${etiqueta}`;
};

const lineas = [];
lineas.push(`-- Restauración del respaldo ${path.basename(entrada)}`);
lineas.push(`-- SHA-256 del archivo: ${sha}`);
lineas.push(`-- Colegio: ${inst.nombre} (${inst.id_externo}) · respaldo del ${r.generado_en} (${r.zona_horaria})`);
lineas.push('-- Requiere todas las migraciones aplicadas y que el colegio NO exista en la base.');
lineas.push('-- CONTIENE DATOS PERSONALES: no guardar en el repositorio.');
lineas.push('');
lineas.push('begin;');
// Los disparadores de asistencia no bloquean sesiones cerradas ni duplican el historial mientras se restaura.
lineas.push(`select set_config('asistencia.restaurando', 'si', true);`);
lineas.push('');
lineas.push(`do $chk$ begin
  if exists (select 1 from public.instituciones where id = '${inst.id}' or id_externo = ${etiqueta}${inst.id_externo}${etiqueta}) then
    raise exception 'Este colegio ya existe en la base. Restaura en un proyecto nuevo o vacío.';
  end if;
end $chk$;`);
lineas.push('');

const conteos = {};
for (const tabla of ORDEN) {
  const filas = t[tabla] ?? [];
  conteos[tabla] = filas.length;
  if (!filas.length) continue;
  // Columnas presentes en el respaldo: las que no vienen toman su valor por defecto en la base nueva.
  const cols = [...new Set(filas.flatMap(f => Object.keys(f)))].filter(c => /^[a-z_][a-z0-9_]*$/.test(c));
  const lista = cols.map(c => `"${c}"`).join(', ');
  lineas.push(`-- ${tabla}: ${filas.length} fila(s)`);
  lineas.push(`insert into public.${tabla} (${lista})`);
  lineas.push(`select ${lista} from jsonb_populate_recordset(null::public.${tabla}, ${lit(filas)}::jsonb);`);
  lineas.push('');
}
// Catálogo de indicadores: ya lo crean las migraciones; solo se agregan los que falten.
if (t.ato_indicadores?.length) {
  lineas.push('-- ato_indicadores (solo los que falten)');
  lineas.push('insert into public.ato_indicadores (codigo, dimension, descripcion)');
  lineas.push(`select codigo, dimension, descripcion from jsonb_populate_recordset(null::public.ato_indicadores, ${lit(t.ato_indicadores)}::jsonb) on conflict (codigo) do nothing;`);
  lineas.push('');
}
// Comprobación final de conteos, dentro de la misma transacción.
const esperado = Object.entries(conteos).filter(([, n]) => n > 0);
lineas.push('do $fin$ declare n int; begin');
for (const [tabla, n] of esperado) {
  const filtro = ['boleta_alertas', 'plan_acciones', 'contactos_familia'].includes(tabla)
    ? `from public.${tabla} x join public.boletas b on b.id = x.boleta_id where b.institucion_id = '${inst.id}'`
    : tabla === 'docente_seccion'
      ? `from public.docente_seccion x join public.secciones s on s.id = x.seccion_id where s.institucion_id = '${inst.id}'`
      : tabla === 'instituciones' ? `from public.instituciones where id = '${inst.id}'` : `from public.${tabla} where institucion_id = '${inst.id}'`;
  lineas.push(`  select count(*) into n ${filtro}; if n <> ${n} then raise exception '${tabla}: se esperaban ${n} filas y hay %', n; end if;`);
}
lineas.push('end $fin$;');
lineas.push('');
lineas.push('commit;');

fs.writeFileSync(salida, lineas.join('\n') + '\n', 'utf8');
console.log(`Respaldo: ${path.basename(entrada)}\nSHA-256:  ${sha}\nColegio:  ${inst.nombre} (${inst.id_externo})\nFecha:    ${r.generado_en}`);
console.log('Filas:', Object.entries(conteos).map(([k, v]) => `${k} ${v}`).join(', '));
console.log(`SQL:      ${salida} (${(fs.statSync(salida).size / 1024).toFixed(0)} KB)`);
console.log('\nSiguiente: en el proyecto de destino (con las migraciones aplicadas) ejecutar ese SQL;\nluego crear el usuario del administrador en Supabase Auth con su mismo correo.');
