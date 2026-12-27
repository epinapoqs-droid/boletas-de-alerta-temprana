// @skill: materias-unidas-o-divididas
// Pruebas de Matemática y fortalecimiento (FAE): unidas con un docente, divididas con dos. PGlite, datos ficticios.
// Uso (fuera del repo): mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-matematica-fae.mjs . && node probar-matematica-fae.mjs <repo> <catalogo_materias_por_nivel_v1.2.json>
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
const [D01, D04] = [await doc('01'), await doc('04')];
const [S71, S74, S101] = [await sec('07-1'), await sec('07-4'), await id(`select s.id from secciones s join niveles n on n.id = s.nivel_id where n.nivel = 10 order by s.nombre limit 1`)];
let r = await como('adm', 'select public.importar_catalogo($1::jsonb, true) r', [fs.readFileSync(catalogo, 'utf8')]);
t('catálogo cargado', !r.error, JSON.stringify(r));
const MAT = await id(`select id from materias where codigo = 'MAT'`), FAE = await id(`select id from materias where codigo = 'FAE'`);
const dar = async (d, s, m, si = true) => (await como('adm', 'select public.soporte_asignar_materia($1, $2, $3, $4) id', [d, s, m, si])).rows?.[0]?.id;
const mias = async (q, s, todas = false) => ((await como(q, 'select * from public.mis_asignaciones($1)', [todas])).rows ?? []).filter(x => x.seccion_id === s);
const abrir = (q, a, f, b = 1, n = 1) => como(q, 'select public.abrir_sesion($1, $2, $3, $4) id', [a, f, b, n]);
const cerrar = (q, x) => como(q, 'select public.cerrar_sesion($1) r', [x]);
const est = (await db.query(`select estudiante_id e from matriculas where seccion_id = $1 and vigente order by 1`, [S74])).rows.map(x => x.e);
const marcar = (q, x, e, l) => como(q, 'select public.guardar_asistencia($1, $2::jsonb)', [x, JSON.stringify([{ estudiante_id: e, lecciones: l }])]);

// ---- Solo Matemática ----
const aMat = await dar(D04, S74, MAT);
let m = await mias('d04', S74);
t('solo Matemática: 5 lecciones, sin mencionar fortalecimiento', m.length === 1 && m[0].lecciones_semana === 5 && m[0].apoyos === '' && !m[0].unificada, JSON.stringify(m));

// ---- El mismo docente: una sola materia de 6 ----
const aFae = await dar(D04, S74, FAE);
m = await mias('d04', S74);
t('mismo docente: una sola fila, Matemática con 6 lecciones', m.length === 1 && m[0].id === aMat && m[0].materia_codigo === 'MAT' && m[0].lecciones_semana === 6 && m[0].unificada && m[0].apoyos === '' && !m[0].es_apoyo, JSON.stringify(m));
t('el admin también ve una sola en todo el colegio', (await mias('adm', S74, true)).length === 1);
r = await como('adm', 'select * from public.soporte_asistencia_seccion($1)', [S74]);
t('listas de soporte: una sola con 6', r.rows?.length === 1 && r.rows[0].lecciones_semana === 6, JSON.stringify(r));
r = await como('adm', 'select * from public.soporte_docentes()');
t('soporte cuenta 1 materia', r.rows?.find(x => x.id === D04)?.materias === 1);
r = await como('adm', 'select * from public.soporte_asignaciones_docente($1)', [D04]);
const sm = r.rows?.find(x => x.seccion_id === S74)?.materias;
t('soporte sabe que el fortalecimiento está unido a Matemática', sm?.length === 2 && sm.find(x => x.codigo === 'FAE').unificada_con === aMat && sm.find(x => x.codigo === 'MAT').unificada_con === null, JSON.stringify(sm));
r = await abrir('d04', aFae, '2026-11-02');
const s1 = r.rows?.[0]?.id;
t('abrir con la asignación de fortalecimiento guarda en Matemática', (await q1('select asignacion_id = $2 ok from asistencia_sesiones where id = $1', [s1, aMat]))?.ok, JSON.stringify(r));
r = await abrir('d04', aMat, '2026-11-02');
t('no se repite el mismo día y bloque', /Ya tienes una sesión/.test(r.error ?? ''), JSON.stringify(r));
r = await marcar('d04', s1, est[0], ['PN']);
t('sin P roja cuando hay un solo docente', /apoyo/.test(r.error ?? ''), JSON.stringify(r));
await marcar('d04', s1, est[0], ['AI']); await cerrar('d04', s1);
r = await como('d01', 'select * from public.sesiones_de($1)', [aMat]);
t('otro docente no ve esas sesiones', !!r.error);

// ---- Pasa a dos docentes ----
await dar(D04, S74, FAE, false);
const aFae1 = await dar(D01, S74, FAE);
m = await mias('d04', S74);
t('dos docentes: Matemática vuelve a 5 y nombra a quien da el fortalecimiento', m.length === 1 && m[0].lecciones_semana === 5 && !m[0].unificada && /FAE.*1\/sem · /.test(m[0].apoyos), JSON.stringify(m));
m = await mias('d01', S74);
t('dos docentes: el otro ve fortalecimiento, 1 lección', m.length === 1 && m[0].id === aFae1 && m[0].es_apoyo && m[0].lecciones_semana === 1, JSON.stringify(m));
t('el admin ve las dos', (await mias('adm', S74, true)).length === 2);
const s2 = (await abrir('d01', aFae1, '2026-11-03')).rows?.[0]?.id;
r = await marcar('d01', s2, est[1], ['PN']);
t('con dos docentes sí hay P roja', !r.error, JSON.stringify(r));
await marcar('d01', s2, est[0], ['AI']); await cerrar('d01', s2);

// ---- Vuelve a uno: la racha y los totales no se pierden ----
await dar(D01, S74, FAE, false); await dar(D04, S74, FAE);
m = await mias('d04', S74);
t('vuelve a un docente: 6 lecciones otra vez', m.length === 1 && m[0].lecciones_semana === 6 && m[0].unificada, JSON.stringify(m));
const s3 = (await abrir('d04', aMat, '2026-11-04')).rows?.[0]?.id;
await marcar('d04', s3, est[0], ['AI']);
r = await cerrar('d04', s3);
t('3 ausencias seguidas a través del cambio activan una boleta', r.rows?.[0]?.r?.creadas === 1, JSON.stringify(r));
r = await como('d04', 'select * from public.resumen_asistencia($1)', [aMat]);
const f0 = r.rows?.find(x => x.estudiante_id === est[0]), f1 = r.rows?.find(x => x.estudiante_id === est[1]);
t('el resumen suma las 3 sesiones (racha 3) y conserva la P roja anterior', f0?.lecciones === 3 && f0.ai === 3 && f0.racha === 3 && f1?.sin_trabajar === 1, JSON.stringify([f0, f1]));

// ---- Sesiones de fortalecimiento propias, de antes de unirse ----
const bFae = await dar(D04, S71, FAE), bMat1 = await dar(D01, S71, MAT);
const s4 = (await abrir('d04', bFae, '2026-11-05')).rows?.[0]?.id;
await dar(D01, S71, MAT, false); const bMat = await dar(D04, S71, MAT);
r = await como('d04', 'select * from public.sesiones_de($1)', [bMat]); m = await mias('d04', S71);
t('las sesiones de fortalecimiento que ya tenía aparecen en Matemática', r.rows?.length === 1 && r.rows[0].id === s4 && m[0].sesiones === 1 && m[0].abiertas === 1, JSON.stringify([r, m]));
t('y las puede confirmar', !(await cerrar('d04', s4)).error);
r = await abrir('d04', bMat, '2026-11-05');
t('tampoco se duplica contra una sesión vieja de fortalecimiento', /Ya tienes una sesión/.test(r.error ?? ''), JSON.stringify(r));

// ---- Otros casos ----
await dar(D01, S71, FAE);
m = await mias('d04', S71);
t('si otro docente también da fortalecimiento, no se unen', m.length === 2 && m.every(x => !x.unificada), JSON.stringify(m));
await db.query(`update docentes set estado = 'inactive' where id = $1`, [D01]);
m = await mias('d04', S71);
t('un docente inactivo no cuenta como segundo docente', m.length === 1 && m[0].unificada, JSON.stringify(m));
await dar(D04, S101, MAT);
m = await mias('d04', S101);
t('décimo: Matemática 5, igual que siempre', m.length === 1 && m[0].lecciones_semana === 5 && !m[0].unificada && m[0].apoyos === '', JSON.stringify(m));
t('anon no llama a mis_asignaciones', !!(await como('anon', 'select * from public.mis_asignaciones()')).error);
r = await como('d04', 'select private.asignacion_principal($1)', [aMat]);
t('las funciones internas no se llaman directo', r.code === '42501', JSON.stringify(r));

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
