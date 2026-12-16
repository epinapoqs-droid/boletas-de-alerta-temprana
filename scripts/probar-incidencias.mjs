// Pruebas de incidencias (catálogo REAC 2026) en PGlite con los datos ficticios del seed.
// Uso (fuera del repo): mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-incidencias.mjs . && node probar-incidencias.mjs <repo>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const [repo] = process.argv.slice(2);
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
const uid = {
  d04: 'aaaaaaaa-0000-0000-0000-000000000004', d01: 'aaaaaaaa-0000-0000-0000-000000000001',
  adm: 'aaaaaaaa-0000-0000-0000-000000000025', fam: 'bbbbbbbb-0000-0000-0000-000000000001',
};
for (const [k, n] of [['d04', '04'], ['d01', '01'], ['adm', '25']])
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid[k], `docente${n}@colegio-prueba.test`]);

async function como(quien, sql, p = []) {
  await db.exec('reset role');
  if (quien === 'anon') await db.exec('set role anon');
  else { await db.exec('set role authenticated'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid[quien]]); }
  try { const r = await db.query(sql, p); return { rows: r.rows }; }
  catch (e) { return { error: e.message, code: e.code }; }
  finally { await db.exec('reset role'); }
}
const id = async (sql, p) => (await q1(sql, p))?.id;
const X = await id(`select id from estudiantes where id_externo = 'EST-000032'`);   // 7-4 (guía: docente04)
const otro = await id(`select st.id from estudiantes st join matriculas m on m.estudiante_id = st.id and m.vigente join secciones s on s.id = m.seccion_id where s.id_externo = 'SEC-2026-07-1' limit 1`);
const reg = (quien, p) => como(quien, 'select public.registrar_incidencia($1::jsonb) r', [JSON.stringify(p)]);

t('catálogo: 36 faltas en 5 categorías', (await q1(`select count(*)::int n, count(distinct categoria)::int c from faltas_reac`)).n === 36);
let r = await como('d04', 'select count(*)::int n from faltas_reac');
t('el docente lee el catálogo', r.rows?.[0]?.n === 36);
r = await como('anon', 'select count(*)::int n from faltas_reac');
t('anon no lee el catálogo de faltas', !!r.error);

// Registrar
r = await reg('d04', { estudiante_id: X, falta_codigo: 'leve_01', detalle: 'Llegó sin el cuaderno', categoria: 'Muy Leve', rebajo_conducta: 0 });
const L = r.rows?.[0]?.r;
t('el guía registra una falta leve de su estudiante', !!L?.id, JSON.stringify(r));
t('categoría y rebajo salen del catálogo (se ignora lo que manda el navegador)', L?.categoria === 'Leve' && L?.rebajo_conducta === 10, JSON.stringify(L));
t('falta leve: no sugiere boleta', L?.sugerir_boleta === false);
r = await reg('d04', { estudiante_id: X, falta_codigo: 'grave_01', fecha: '2026-11-20' });
const G = r.rows?.[0]?.r;
t('falta grave: sugiere boleta ATO', G?.sugerir_boleta === true && 'boleta_abierta' in G, JSON.stringify(G));
t('la incidencia guarda sección, docente y fecha', (await q1(`select (seccion_id is not null and docente_id is not null and fecha = '2026-11-20') ok from incidencias where id = $1`, [G?.id])).ok);
r = await reg('d04', { estudiante_id: otro, falta_codigo: 'leve_01' });
t('no registra en un estudiante de otra sección', r.error && r.code === '42501', JSON.stringify(r));
r = await reg('d04', { estudiante_id: X, falta_codigo: 'no_existe' });
t('falta que no está en el catálogo: rechazada', r.error && /catálogo/.test(r.error));
r = await reg('d04', { estudiante_id: X, falta_codigo: 'leve_01', fecha: '2099-01-01' });
t('fecha futura: rechazada', r.error && /futura/.test(r.error));
r = await reg('d04', { estudiante_id: 'no-es-uuid', falta_codigo: 'leve_01' });
t('estudiante mal escrito: rechazado', !!r.error);
r = await como('d04', `insert into incidencias (institucion_id, estudiante_id, fecha, falta_codigo, categoria, rebajo_conducta) select institucion_id, id, current_date, 'leve_01', 'Leve', 0 from estudiantes where id = $1`, [X]);
t('no se escribe directo en la tabla', r.error && /permission denied/.test(r.error));
r = await reg('anon', { estudiante_id: X, falta_codigo: 'leve_01' });
t('anon no registra', !!r.error);

// Ver
r = await como('d04', 'select count(*)::int n from incidencias');
t('el guía ve las 2 incidencias de su sección', r.rows?.[0]?.n === 2);
r = await como('d01', 'select count(*)::int n from incidencias');
t('otro docente no las ve', r.rows?.[0]?.n === 0);
r = await como('adm', 'select count(*)::int n from incidencias');
t('el administrador las ve', r.rows?.[0]?.n === 2);

// Anular
r = await como('d01', 'select public.anular_incidencia($1, $2)', [L?.id, 'Me equivoqué']);
t('otro docente no anula', !!r.error);
r = await como('d04', 'select public.anular_incidencia($1, $2)', [L?.id, 'no']);
t('anular sin motivo suficiente: rechazado', r.error && /motivo/.test(r.error));
r = await como('d04', 'select public.anular_incidencia($1, $2)', [L?.id, 'Registrada por error']);
t('quien la registró la anula con motivo', !r.error, JSON.stringify(r));
t('anulada, no borrada', (await q1(`select estado, anulada_motivo from incidencias where id = $1`, [L?.id]))?.estado === 'anulada');
r = await como('adm', 'select public.anular_incidencia($1, $2)', [L?.id, 'Otra vez']);
t('no se anula dos veces', r.error && /ya estaba/.test(r.error));

// Familia
r = await como('adm', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify({ cedula: '012340567', nombre: 'Ana', apellido1: 'Mora', apellido2: 'Solís', telefono: '8888-0000', parentesco: 'madre', estudiante_id: X })]);
t('encargado de X creado', !!r.rows?.[0]?.id, JSON.stringify(r));
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.fam, '012340567@familia.boletas-ato.invalid']);
r = await como('fam', 'select * from public.familia_incidencias($1)', [X]);
t('la familia ve solo la incidencia vigente (no la anulada)', r.rows?.length === 1 && r.rows[0].categoria === 'Grave', JSON.stringify(r));
t('la familia ve falta, artículo, rebajo y acción correctiva, sin el docente', r.rows?.[0]?.articulo > 0 && r.rows[0].accion_correctiva && !('docente_id' in r.rows[0]));
r = await como('fam', 'select * from public.familia_incidencias($1)', [otro]);
t('la familia no ve a otro estudiante', r.error && r.code === '42501');
r = await como('fam', 'select count(*)::int n from incidencias');
t('la familia no lee la tabla directa', r.rows?.[0]?.n === 0);
r = await como('d04', 'select * from public.familia_incidencias($1)', [X]);
t('un docente no usa el portal de la familia', !!r.error);

// Respaldo
r = await como('adm', 'select public.respaldo_completo() j');
const resp = JSON.parse(r.rows?.[0]?.j ?? '{}');
t('respaldo: incluye incidencias y el catálogo de faltas', resp.tablas?.incidencias?.length === 2 && resp.tablas?.faltas_reac?.length === 36 && resp.tablas?.buzon_mensajes, JSON.stringify(Object.keys(resp.tablas ?? {})));

r = await q1(`select count(*)::int n from pg_tables where schemaname = 'public' and not rowsecurity`);
t('todas las tablas públicas con RLS', r.n === 0);

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
