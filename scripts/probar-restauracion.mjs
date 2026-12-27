// @skill: supabase-respaldo-y-restauracion
// Prueba de restauración del respaldo completo, con datos FICTICIOS (supabase/seed.sql) en PGlite.
// Comprueba que respaldo_completo() + scripts/restaurar-respaldo.mjs reconstruyen la base idéntica.
//
// Uso (fuera del repo, para no dejar node_modules aquí):
//   mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-restauracion.mjs . && node probar-restauracion.mjs <ruta-del-repo>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const repo = process.argv[2];
const mig = `${repo}/supabase/migrations`;
let ok = 0, bad = 0;
const t = (n, c, x = '') => { if (c) { ok++; console.log('OK  ', n); } else { bad++; console.log('FALLA', n, x); } };
async function base() {
  const db = new PGlite();
  await db.exec(`create role anon nologin; create role authenticated nologin;
create schema auth; create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
create function public.rls_auto_enable() returns void language sql as $$ select $$;`);
  for (const f of fs.readdirSync(mig).sort()) await db.exec(fs.readFileSync(`${mig}/${f}`, 'utf8'));
  return db;
}
const as = async (db, uid, sql) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub','${uid}',false); set role authenticated;`);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
};
// Huella estricta: md5 de cada tabla completa (todas las columnas, mismos uuid), sin auth_user_id.
const TABLAS = ['instituciones','anios_lectivos','niveles','docentes','secciones','docente_seccion','estudiantes','matriculas','boletas','boleta_alertas','plan_acciones','contactos_familia','bitacoras_ato','ato_indicadores',
  'materias','plan_estudios','bloques_horario','asignaciones','asignacion_estudiantes','asistencia_sesiones','asistencia_lista','asistencia_excepciones','asistencia_historial','asistencia_avisos','asistencia_ato_disparos','asistencia_ajustes','asistencia_justif_docente','encargados','encargado_estudiante','buzon_ajustes','buzon_hilos','buzon_mensajes','soporte_secciones'];
async function huella(db) {
  const h = {};
  for (const x of TABLAS) {
    const q = (x === 'docentes' || x === 'encargados') ? `select md5(coalesce(string_agg((to_jsonb(t) - 'auth_user_id')::text, '#' order by (to_jsonb(t) - 'auth_user_id')::text), '')) h, count(*)::int n from public.${x} t`
                               : `select md5(coalesce(string_agg(to_jsonb(t)::text, '#' order by to_jsonb(t)::text), '')) h, count(*)::int n from public.${x} t`;
    h[x] = (await db.query(q)).rows[0];
  }
  return h;
}

// 1) Base original: migraciones + seed ficticio + movimientos
const A = await base();
await A.exec(fs.readFileSync(`${repo}/supabase/seed.sql`, 'utf8'));
const ADMIN = '00000000-0000-0000-0000-00000000aaaa';
const correo = (await A.query(`select correo from docentes where id_externo='DOC-0025'`)).rows[0].correo;
await A.query(`insert into auth.users values ($1,$2)`, [ADMIN, correo]);
// un traslado (historial de matrículas) y una bitácora
const est = (await A.query(`select e.id, m.seccion_id from estudiantes e join matriculas m on m.estudiante_id=e.id and m.vigente limit 1`)).rows[0];
const otra = (await A.query(`select id from secciones where id <> $1 limit 1`, [est.seccion_id])).rows[0].id;
await as(A, ADMIN, `select public.trasladar_estudiante('${est.id}','${otra}','prueba de restauración')`);
await as(A, ADMIN, `select public.generar_bitacora_ato(current_date)`);
await as(A, ADMIN, `update docentes set puede_respaldar = true, puede_ver_historial_ato = true where id_externo = 'DOC-0001'`);
// asistencia: catálogo mínimo, una materia, 3 sesiones cerradas con un ausente → boleta automática
const CAT = { modulo: 'catalogo_academico', materias: [{ codigo: 'MAT', nombre: 'Matemática', tipo: 'basica' }, { codigo: 'ESP', nombre: 'Español', tipo: 'basica' }, { codigo: 'FAE', nombre: 'Matemática Reforzamiento (FAE)', tipo: 'fortalecimiento', apoya_a: 'MAT' }],
  plan_por_nivel: { '7': { materias: [{ materia: 'MAT', lecciones_semana: 5 }, { materia: 'ESP', lecciones_semana: 5 }] } },
  bloques_horario: { bloques: [{ numero: 1, inicio: '07:00', fin: '07:40', par: 1 }, { numero: 2, inicio: '07:40', fin: '08:20', par: 1 }] } };
await as(A, ADMIN, `select public.importar_catalogo('${JSON.stringify(CAT)}'::jsonb, true)`);
const sec7 = (await A.query(`select s.id from secciones s join niveles n on n.id = s.nivel_id where n.nivel = 7 order by s.nombre limit 1`)).rows[0].id;
const mat = (await A.query(`select id from materias where codigo = 'MAT'`)).rows[0].id;
const asg = (await as(A, ADMIN, `select public.asignar_materia('${sec7}', '${mat}', true) id`))[0].id;
const aus = (await A.query(`select m.estudiante_id id from matriculas m where m.seccion_id = $1 and m.vigente and not exists (select 1 from boletas b where b.estudiante_id = m.estudiante_id) limit 1`, [sec7])).rows[0].id;
for (const f of ['2026-11-02', '2026-11-04', '2026-11-06']) {
  const s = (await as(A, ADMIN, `select public.abrir_sesion('${asg}', '${f}', 1, 2) id`))[0].id;
  await as(A, ADMIN, `select public.guardar_asistencia('${s}', '[{"estudiante_id":"${aus}","lecciones":["AI","E"]}]'::jsonb)`);
  await as(A, ADMIN, `select public.cerrar_sesion('${s}')`);
}
// justificación del docente en su registro propio (tabla aparte)
const s1 = (await A.query(`select id from asistencia_sesiones order by fecha limit 1`)).rows[0].id;
await as(A, ADMIN, `select public.justificar_en_mi_registro('${s1}', '${aus}', 'prueba de respaldo')`);
await as(A, ADMIN, `select public.cambiar_periodo(2)`);
// encargado con cuenta y una conversación del buzón
await as(A, ADMIN, `select public.guardar_encargado('${JSON.stringify({ cedula: '012340567', nombre: 'Ana', apellido1: 'Mora', estudiante_id: aus, parentesco: 'madre' })}'::jsonb)`);
const FAM = '00000000-0000-0000-0000-00000000fa01';
await A.query(`insert into auth.users values ($1, '012340567@familia.boletas-ato.invalid')`, [FAM]);
const hilo = (await as(A, ADMIN, `select public.buzon_escribir('${aus}', 'Ausencias', 'Faltó tres días.') h`))[0].h;
await as(A, FAM, `select public.buzon_responder('${hilo}', 'Gracias, estuvo enfermo.')`);
await as(A, ADMIN, `select public.cambiar_ajustes_buzon(2)`);
// panel de soporte: el admin sigue una sección
await as(A, ADMIN, `select public.soporte_secciones_elegir(array['${sec7}']::uuid[], true)`);
const txt = (await as(A, ADMIN, `select public.respaldo_completo() txt`))[0].txt;
const dir = fs.mkdtempSync('/tmp/resp-');
fs.writeFileSync(`${dir}/respaldo.json`, txt);
const hA = await huella(A);
t('original con datos', hA.estudiantes.n === 250 && hA.boletas.n === 16 && hA.asistencia_sesiones.n === 3 && hA.asistencia_ato_disparos.n === 1 && hA.matriculas.n === 251 && hA.bitacoras_ato.n === 1 && hA.encargados.n === 1 && hA.buzon_mensajes.n === 2 && hA.buzon_ajustes.n === 1 && hA.soporte_secciones.n === 1, JSON.stringify(hA));

// 2) Generar el SQL con el script
const out = execFileSync('node', [`${repo}/scripts/restaurar-respaldo.mjs`, `${dir}/respaldo.json`], { encoding: 'utf8' });
console.log(out.split('\n').slice(0, 5).join('\n'));
const sql = fs.readFileSync(`${dir}/respaldo.restaurar.sql`, 'utf8');
t('el script se niega a escribir dentro del repo', (() => { try { execFileSync('node', [`${repo}/scripts/restaurar-respaldo.mjs`, `${dir}/respaldo.json`, `${repo}/x.sql`], { stdio: 'pipe' }); return false; } catch (e) { return /repositorio/.test(String(e.stderr)) && !fs.existsSync(`${repo}/x.sql`); } })());
fs.writeFileSync(`${dir}/otro.json`, JSON.stringify({ formato: 'bitacora-ato-mensual' }));
t('rechaza un archivo que no es respaldo', (() => { try { execFileSync('node', [`${repo}/scripts/restaurar-respaldo.mjs`, `${dir}/otro.json`], { stdio: 'pipe' }); return false; } catch { return true; } })());

// 3) Base nueva vacía: restaurar y comparar
const B = await base();
await B.exec(sql);
const hB = await huella(B);
for (const x of TABLAS) t(`tabla ${x} idéntica (${hA[x].n} filas)`, hA[x].h === hB[x].h && hA[x].n === hB[x].n, `${JSON.stringify(hA[x])} vs ${JSON.stringify(hB[x])}`);
// el admin vuelve a entrar: el disparador lo vincula y ve todo
await B.query(`insert into auth.users values ($1,$2)`, [ADMIN, correo]);
const vis = (await as(B, ADMIN, `select (select count(*)::int from estudiantes) e, (select count(*)::int from boletas) b, (select count(*)::int from bitacoras_ato) bi`))[0];
t('admin restaurado entra y ve todo', vis.e === 250 && vis.b === 16 && vis.bi === 1, JSON.stringify(vis));
const hist = await as(B, ADMIN, `select count(*)::int n from public.historial_ato_estudiante((select estudiante_id from boletas limit 1))`);
t('funciones siguen andando tras restaurar', hist[0].n >= 1);
const perm = (await B.query(`select puede_respaldar from docentes where id_externo='DOC-0001'`)).rows[0];
t('permisos restaurados', perm.puede_respaldar === true);

// 4) Restaurar dos veces: se rechaza sin dejar nada a medias
let err = '';
try { await B.exec(sql); } catch (e) { err = e.message; await B.exec('rollback'); }
const hB2 = await huella(B);
t('segunda restauración rechazada', /ya existe/.test(err), err);
t('nada cambió tras el rechazo', JSON.stringify(hB2) === JSON.stringify(await huella(B)) && hB2.estudiantes.n === 250);

// 5) Esquema más nuevo (columna extra con valor por defecto): igual restaura
const C = await base();
await C.exec(`alter table public.estudiantes add column apodo text not null default ''`);
await C.exec(sql);
t('restaura en un esquema con columnas nuevas', (await C.query(`select count(*)::int n from estudiantes where apodo = ''`)).rows[0].n === 250);

// 6) Respaldo dañado (falta una boleta referida por alertas): falla y no deja nada
const roto = JSON.parse(txt); roto.tablas.boletas.shift();
fs.writeFileSync(`${dir}/roto.json`, JSON.stringify(roto));
execFileSync('node', [`${repo}/scripts/restaurar-respaldo.mjs`, `${dir}/roto.json`], { stdio: 'pipe' });
const D = await base();
let e2 = ''; try { await D.exec(fs.readFileSync(`${dir}/roto.restaurar.sql`, 'utf8')); } catch (e) { e2 = e.message; await D.exec('rollback'); }
t('respaldo dañado: falla', !!e2, e2);
t('respaldo dañado: no queda nada a medias', (await D.query(`select count(*)::int n from estudiantes`)).rows[0].n === 0);

fs.rmSync(dir, { recursive: true, force: true });
console.log(`\n${ok} bien, ${bad} fallas`);
process.exit(bad ? 1 : 0);
