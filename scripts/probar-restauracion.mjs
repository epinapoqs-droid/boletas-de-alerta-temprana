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
const TABLAS = ['instituciones','anios_lectivos','niveles','docentes','secciones','docente_seccion','estudiantes','matriculas','boletas','boleta_alertas','plan_acciones','contactos_familia','bitacoras_ato','ato_indicadores'];
async function huella(db) {
  const h = {};
  for (const x of TABLAS) {
    const q = x === 'docentes' ? `select md5(coalesce(string_agg((to_jsonb(t) - 'auth_user_id')::text, '#' order by (to_jsonb(t) - 'auth_user_id')::text), '')) h, count(*)::int n from public.${x} t`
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
const txt = (await as(A, ADMIN, `select public.respaldo_completo() txt`))[0].txt;
const dir = fs.mkdtempSync('/tmp/resp-');
fs.writeFileSync(`${dir}/respaldo.json`, txt);
const hA = await huella(A);
t('original con datos', hA.estudiantes.n === 250 && hA.boletas.n === 15 && hA.matriculas.n === 251 && hA.bitacoras_ato.n === 1, JSON.stringify(hA));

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
t('admin restaurado entra y ve todo', vis.e === 250 && vis.b === 15 && vis.bi === 1, JSON.stringify(vis));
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
