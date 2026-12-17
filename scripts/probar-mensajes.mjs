// Pruebas de mensajes predeterminados con código y difusión a secciones, en PGlite (datos ficticios del seed).
// Uso (fuera del repo): mkdir -p ~/pgt /tmp/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-mensajes.mjs . && node probar-mensajes.mjs <repo>
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [repo] = process.argv.slice(2);
const dirMig = `${repo}/supabase/migrations`, seed = `${repo}/supabase/seed.sql`;
let ok = 0, mal = 0;
const t = (nombre, cond, extra = '') => { if (cond) { ok++; console.log('  ✓', nombre); } else { mal++; console.log('  ✗', nombre, extra); } };

async function base(conSeed) {
  const db = new PGlite();
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true),'')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;
    create function public.rls_auto_enable() returns void language sql as $$ select $$;
  `);
  for (const f of fs.readdirSync(dirMig).filter(f => f.endsWith('.sql')).sort()) await db.exec(fs.readFileSync(path.join(dirMig, f), 'utf8'));
  if (conSeed) await db.exec(fs.readFileSync(seed, 'utf8'));
  return db;
}
const db = await base(true);
const q1 = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const uid = {
  d04: 'aaaaaaaa-0000-0000-0000-000000000004', d01: 'aaaaaaaa-0000-0000-0000-000000000001',
  d02: 'aaaaaaaa-0000-0000-0000-000000000002', adm: 'aaaaaaaa-0000-0000-0000-000000000025',
  fam: 'bbbbbbbb-0000-0000-0000-000000000001', fam2: 'bbbbbbbb-0000-0000-0000-000000000002',
};
for (const [k, n] of [['d04', '04'], ['d01', '01'], ['d02', '02'], ['adm', '25']])
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid[k], `docente${n}@colegio-prueba.test`]);

async function como(quien, sql, p = []) {
  await db.exec('reset role');
  if (quien === 'anon') await db.exec('set role anon');
  else { await db.exec('set role authenticated'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid[quien]]); }
  try { const r = await db.query(sql, p); return { rows: r.rows }; }
  catch (e) { return { error: e.message, code: e.code }; }
  finally { await db.exec('reset role'); }
}
const sec = async (x) => (await q1(`select id from secciones where id_externo = $1`, [x])).id;
const s74 = await sec('SEC-2026-07-4'), s71 = await sec('SEC-2026-07-1'), s72 = await sec('SEC-2026-07-2');
const est74 = (await db.query(`select m.estudiante_id id from matriculas m where m.seccion_id = $1 and m.vigente order by m.id_externo limit 3`, [s74])).rows.map(r => r.id);
const [X, Y, H] = est74;
const otro = (await q1(`select m.estudiante_id id from matriculas m where m.seccion_id = $1 and m.vigente limit 1`, [s71])).id;
const nombre = async (e) => (await q1('select nombre_completo n from estudiantes where id = $1', [e])).n;

// ---- Preparación: encargados (X y H hermanos con la misma encargada; Y con otro; uno en 7-1 sin cuenta) ----
const ficha = { cedula: '012340567', nombre: 'Ana', apellido1: 'Mora', apellido2: 'Solís', telefono: '8888-0000', parentesco: 'madre', estudiante_id: X };
for (const f of [ficha, { ...ficha, estudiante_id: H }, { ...ficha, cedula: '301230456', nombre: 'Luis', parentesco: 'padre', estudiante_id: Y },
                 { ...ficha, cedula: '401230456', nombre: 'Eva', estudiante_id: otro }]) {
  const r = await como('adm', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify(f)]);
  if (r.error) throw new Error(r.error);
}
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.fam, '012340567@familia.boletas-ato.invalid']);
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.fam2, '301230456@familia.boletas-ato.invalid']);
t('preparación: 3 encargados, 2 con cuenta', (await q1('select count(*)::int n, count(auth_user_id)::int c from encargados')).c === 2);

// ---- Catálogo ----
let r = await como('d04', 'select * from public.buzon_plantillas_disponibles()');
t('catálogo: 14 mensajes disponibles para el docente', r.rows?.length === 14, JSON.stringify(r.error ?? r.rows?.length));
t('catálogo: en orden (AUS-01 primero, DOC-02 último)', r.rows?.[0]?.codigo === 'AUS-01' && r.rows?.[13]?.codigo === 'DOC-02');
t('catálogo: 9 individuales y 5 grupales', r.rows?.filter(x => x.alcance === 'individual').length === 9 && r.rows?.filter(x => x.alcance === 'grupal').length === 5);
t('catálogo: conducta la puede enviar cualquier docente', r.rows?.filter(x => x.cualquier_docente).map(x => x.codigo).join() === 'INC-01,INC-02');
t('catálogo: todos empiezan con el saludo fijo', r.rows?.every(x => x.cuerpo.startsWith('Buenas tardes, padre de familia o encargado.\n\nEl siguiente mensaje es para ')));
t('catálogo: campos calculados (AUS-01)', JSON.stringify(r.rows?.[0]?.campos) === JSON.stringify(['docente', 'estudiante', 'fecha', 'materia', 'seccion']), JSON.stringify(r.rows?.[0]?.campos));
t('catálogo: DOC-01 pide el asunto del docente ({detalle})', r.rows?.find(x => x.codigo === 'DOC-01')?.campos.includes('detalle'));
t('catálogo: ids fijos', (await q1(`select count(*)::int n from buzon_plantilla_versiones where id::text like '5a000001-0000-4000-8000-%'`)).n === 14);
r = await como('anon', 'select count(*) from buzon_plantillas');
t('anon no lee el catálogo', !!r.error);
r = await como('fam', 'select * from public.buzon_plantillas_disponibles()');
t('la familia no pide el catálogo del docente', !!r.error);

// ---- Versiones inmutables ----
const v1 = (await q1(`select id from buzon_plantilla_versiones where id = '5a000001-0000-4000-8000-000000000001'`)).id;
let e = ''; try { await db.query(`update buzon_plantilla_versiones set cuerpo = 'x' where id = $1`, [v1]); } catch (x) { e = x.message; }
t('ni el dueño de la base cambia una versión', /no se cambian/.test(e), e);
e = ''; try { await db.query(`delete from buzon_plantilla_versiones where id = $1`, [v1]); } catch (x) { e = x.message; }
t('ni la borra', /no se cambian/.test(e), e);
e = ''; try { await db.query(`delete from buzon_plantillas where codigo = 'AUS-01'`); } catch (x) { e = x.message; }
t('las plantillas no se borran', /no se borran/.test(e), e);
e = ''; try { await db.query(`update buzon_plantillas set alcance = 'grupal' where codigo = 'AUS-01'`); } catch (x) { e = x.message; }
t('el alcance no cambia', /no cambian/.test(e), e);
e = ''; try { await db.query(`insert into buzon_plantilla_versiones (plantilla_id, version, asunto, cuerpo) values ('5a000000-0000-4000-8000-000000000001', 9, 'x', 'Hola {clave}')`); } catch (x) { e = x.message; }
t('campos desconocidos rechazados', /desconocidos/.test(e), e);
r = await como('adm', `update buzon_plantilla_versiones set cuerpo = 'x'`);
t('nadie escribe directo en las tablas (admin)', /permission denied/.test(r.error ?? ''), JSON.stringify(r));
r = await como('d04', `insert into buzon_difusiones (institucion_id, plantilla_version_id) select institucion_id, $1 from docentes limit 1`, [v1]);
t('nadie escribe directo en difusiones', /permission denied/.test(r.error ?? ''), JSON.stringify(r));

// ---- Mensaje individual ----
const vars = { materia: 'Matemática', fecha: '2026-11-04' };
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'AUS-01', JSON.stringify(vars)]);
const HILO = r.rows?.[0]?.h;
t('AUS-01 enviado a la familia de X', !!HILO, JSON.stringify(r));
const msg = await q1('select m.*, h.asunto from buzon_mensajes m join buzon_hilos h on h.id = m.hilo_id where m.hilo_id = $1', [HILO]);
const nX = await nombre(X);
t('asunto armado con el estudiante', msg?.asunto === `Ausencia de ${nX}`, msg?.asunto);
t('texto armado: saludo, estudiante, sección, materia y fecha DD/MM/AAAA',
  msg?.cuerpo.startsWith('Buenas tardes, padre de familia o encargado.') && msg.cuerpo.includes(nX) && msg.cuerpo.includes('sección 7-4')
  && msg.cuerpo.includes('lección de Matemática el 04/11/2026') && !/\{/.test(msg.cuerpo), msg?.cuerpo);
t('firma con el nombre del docente', /Atentamente,\n.+$/.test(msg?.cuerpo ?? '') && !msg.cuerpo.endsWith('{docente}'));
t('guarda código (versión) y datos', msg?.plantilla_version_id === v1 && JSON.stringify(msg?.variables) === JSON.stringify({ fecha: '04/11/2026', materia: 'Matemática' }), JSON.stringify(msg?.variables));
r = await como('fam', 'select * from public.buzon_mis_hilos()');
t('la familia lo ve en su buzón de siempre', r.rows?.some(x => x.id === HILO && x.no_leidos === 1 && x.puede_responder), JSON.stringify(r));
r = await como('fam', 'select public.buzon_responder($1, $2) id', [HILO, 'Estaba enfermo, mañana llevo la boleta.']);
t('y responde como siempre', !!r.rows?.[0]?.id, JSON.stringify(r));
r = await como('d04', 'select public.buzon_escribir_plantilla(null, $1, $2::jsonb, $3) h', ['CIT-01', JSON.stringify({ fecha: '2026-11-10', hora: '14:30', lugar: 'Orientación' }), HILO]);
t('otro mensaje predeterminado en la misma conversación', r.rows?.[0]?.h === HILO, JSON.stringify(r));

// Validaciones de los datos.
const malos = [
  [{ materia: 'Matemática' }, /Falta el dato «fecha»/],
  [{ ...vars, fecha: '04/11/2026' }, /AAAA-MM-DD/],
  [{ ...vars, fecha: '2026-02-30' }, /no es válida/],
  [{ ...vars, materia: 'Mate {docente}' }, /no permitidos/],
  [{ ...vars, materia: '<script>' }, /no permitidos/],
  [{ ...vars, estudiante: 'Otro nombre' }, /no permitido/],
  [{ ...vars, materia: 'x'.repeat(101) }, /100 caracteres/],
];
for (const [v, re] of malos) {
  r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'AUS-01', JSON.stringify(v)]);
  t(`datos rechazados: ${JSON.stringify(v).slice(0, 50)}`, re.test(r.error ?? ''), r.error);
}
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'AUS-03', JSON.stringify({ materia: 'Matemática', cantidad: '0' })]);
t('cantidad 0 rechazada', /1 a 999/.test(r.error ?? ''), r.error);
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'CIT-01', JSON.stringify({ fecha: '2026-11-10', hora: '25:00', lugar: 'x' })]);
t('hora 25:00 rechazada', /HH:MM/.test(r.error ?? ''), r.error);
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'ZZZ-99', '{}']);
t('código inexistente', r.code === 'P0002', JSON.stringify(r));
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'REU-01', '{}']);
t('un grupal no se manda a una familia', /difusión/.test(r.error ?? ''), r.error);

// Permisos.
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [otro, 'AUS-01', JSON.stringify(vars)]);
t('ausencias: solo estudiantes de mis secciones', r.code === '42501', JSON.stringify(r));
r = await como('d02', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'INC-01', JSON.stringify(vars)]);
const HILO2 = r.rows?.[0]?.h;
t('conducta: cualquier docente del colegio (docente02 a X de 7-4)', !!HILO2, JSON.stringify(r));
r = await como('d04', 'select count(*)::int n from buzon_hilos where id = $1', [HILO2]);
t('el hilo de docente02 no lo ve docente04 (decisión 5)', r.rows?.[0]?.n === 0);
r = await como('fam', 'select * from public.buzon_mis_hilos()');
t('la familia ve los dos hilos', r.rows?.length === 2, JSON.stringify(r.rows?.length));
r = await como('fam2', 'select public.buzon_hilo($1)', [HILO]);
t('otra familia no abre el hilo', r.code === 'P0002');
r = await como('d01', 'select public.buzon_escribir_plantilla(null, $1, $2::jsonb, $3) h', ['AUS-01', JSON.stringify(vars), HILO]);
t('otro docente no escribe en mi hilo', r.code === 'P0002');

// ---- Difusión ----
r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s74], 'REU-01', JSON.stringify({ fecha: '2026-12-01', hora: '17:00', lugar: 'el gimnasio' })]);
const D1 = r.rows?.[0]?.r;
t('REU-01 a 7-4: 3 familias (hermanos X y H por separado), 0 sin cuenta... salvo ninguna', D1?.destinos === 3 && D1?.sin_cuenta === 0, JSON.stringify(r));
t('se guarda una sola difusión con 1 sección y 3 filas cortas',
  (await q1('select (select count(*)::int from buzon_difusiones) d, (select count(*)::int from buzon_difusion_secciones) s, (select count(*)::int from buzon_difusion_destinos) x')).x === 3);
r = await como('fam', 'select * from public.familia_difusiones()');
const nH = await nombre(H);
t('la familia de X y H ve 2 (uno por cada hijo)', r.rows?.length === 2 && r.rows.some(x => x.estudiante === nH), JSON.stringify(r.rows?.map(x => x.estudiante)));
const f0 = r.rows?.[0];
t('texto completo armado al leer (sección, fecha, hora, lugar, docente)',
  f0?.asunto === 'Reunión de padres de familia, sección 7-4' && f0.cuerpo.includes('sección 7-4 el 01/12/2026 a las 17:00 en el gimnasio') && !/\{/.test(f0.cuerpo + f0.asunto) && !!f0.docente, JSON.stringify(f0));
r = await como('fam', 'select public.familia_difusiones_no_leidas() n');
t('2 sin leer', r.rows?.[0]?.n === 2);
r = await como('fam2', 'select public.familia_difusion_leer($1)', [f0.id]);
t('otra familia no marca mi mensaje', r.code === 'P0002');
r = await como('fam', 'select public.familia_difusion_leer($1)', [f0.id]);
r = await como('fam', 'select public.familia_difusion_leer($1, true)', [f0.id]);
t('leído y «Recibido»', !r.error && (await como('fam', 'select public.familia_difusiones_no_leidas() n')).rows[0].n === 1);
r = await como('d04', 'select * from public.buzon_mis_difusiones()');
t('el docente ve el conteo: 3 familias, 1 leyó, 1 recibido', r.rows?.[0]?.total === 3 && r.rows[0].leidos === 1 && r.rows[0].recibidos === 1 && r.rows[0].secciones === '7-4', JSON.stringify(r));
r = await como('fam', 'select count(*)::int n from buzon_difusion_destinos');
t('RLS: la familia solo ve sus 2 filas', r.rows?.[0]?.n === 2);
r = await como('fam', 'select count(*)::int n from buzon_difusiones');
t('RLS: la familia no ve la tabla de difusiones (solo por la función)', r.rows?.[0]?.n === 0);
r = await como('d01', 'select (select count(*)::int from buzon_difusiones) d, (select count(*)::int from buzon_difusion_destinos) x');
t('RLS: otro docente no ve mi difusión', r.rows?.[0]?.d === 0 && r.rows[0].x === 0);
r = await como('adm', 'select (select count(*)::int from buzon_difusiones) d');
t('RLS: tampoco el administrador (decisión 5)', r.rows?.[0]?.d === 0);

r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s71], 'TRA-02', JSON.stringify({ materia: 'Ciencias', fecha: '2026-12-02' })]);
t('difusión a una sección ajena: rechazada', r.code === '42501', JSON.stringify(r));
r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[], 'TRA-02', JSON.stringify({ materia: 'Ciencias', fecha: '2026-12-02' })]);
t('sin secciones: rechazada', /al menos una/.test(r.error ?? ''));
r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s74], 'AUS-01', JSON.stringify(vars)]);
t('un individual no se difunde', /una sola familia/.test(r.error ?? ''));
r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s74], 'DOC-01', JSON.stringify({ fecha: '2026-12-05' })]);
t('DOC-01 sin asunto: rechazada', /«detalle»/.test(r.error ?? ''), r.error);
r = await como('adm', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s71, s72, s71], 'DOC-01', JSON.stringify({ fecha: '2026-12-05', detalle: 'Constancia de vacunas' })]);
t('admin difunde a 7-1 y 7-2 (repetida se cuenta una vez): 1 familia, sin cuenta', r.rows?.[0]?.r?.destinos === 1 && r.rows[0].r.sin_cuenta === 1, JSON.stringify(r));
t('2 secciones guardadas', (await q1('select count(*)::int n from buzon_difusion_secciones where difusion_id = $1', [r.rows?.[0]?.r?.id])).n === 2);
r = await como('d02', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s72], 'DOC-02', '{}']);
t('sección sin encargados: no deja nada a medias', /Ninguna familia/.test(r.error ?? '') && (await q1('select count(*)::int n from buzon_difusiones')).n === 2, r.error);
for (let i = 0; i < 9; i++) await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s74], 'DOC-02', '{}']);
r = await como('d04', 'select public.buzon_difundir($1::uuid[], $2, $3::jsonb) r', [[s74], 'DOC-02', '{}']);
t('máximo 10 difusiones por día', /10 envíos/.test(r.error ?? ''), r.error);

// ---- El administrador ajusta un mensaje: versión nueva, la vieja intacta ----
r = await como('d04', 'select public.buzon_plantilla_guardar($1, $2, $3, $4, $5) id', ['AUS-01', 'Ausencias', 'individual', 'x', 'y']);
t('un docente no cambia mensajes', r.code === '42501');
const nuevo = 'Buenas tardes, padre de familia o encargado.\n\nEl siguiente mensaje es para informarle que {estudiante} faltó a {materia} el {fecha}.\n\nAtentamente,\n{docente}';
r = await como('adm', 'select public.buzon_plantilla_guardar($1, $2, $3, $4, $5) id', ['AUS-01', 'Ausencias', 'individual', 'Ausencia de {estudiante}', nuevo]);
t('el admin crea la versión del colegio', !!r.rows?.[0]?.id, JSON.stringify(r));
r = await como('adm', 'select public.buzon_plantilla_guardar($1, $2, $3, $4, $5) id', ['AUS-01', 'Ausencias', 'grupal', 'x', 'y']);
t('no cambia el alcance de un código', /alcance no cambia/.test(r.error ?? ''), r.error);
r = await como('d04', `select version, cuerpo from public.buzon_plantillas_disponibles() where codigo = 'AUS-01'`);
t('el docente ya usa la del colegio', r.rows?.[0]?.cuerpo === nuevo && r.rows[0].version === 1);
t('el mensaje enviado antes no cambió', (await q1('select cuerpo from buzon_mensajes where id = $1', [msg.id])).cuerpo === msg.cuerpo);
r = await como('adm', 'select public.buzon_plantilla_activar($1, false)', ['TAR-02']);
r = await como('d04', 'select count(*)::int n from public.buzon_plantillas_disponibles()');
t('desactivar un mensaje del catálogo solo para el colegio', r.rows?.[0]?.n === 13, JSON.stringify(r));
r = await como('d04', 'select public.buzon_escribir_plantilla($1, $2, $3::jsonb) h', [X, 'TAR-02', JSON.stringify({ materia: 'x', cantidad: '3' })]);
t('desactivado no se puede enviar', r.code === 'P0002');
await como('adm', 'select public.buzon_plantilla_activar($1, true)', ['TAR-02']);
r = await como('d04', `select version, cuerpo from public.buzon_plantillas_disponibles() where codigo = 'TAR-02'`);
t('reactivado vuelve con el texto del catálogo', r.rows?.[0]?.cuerpo.includes('llegadas tardías'));
t('el catálogo general sigue igual', (await q1(`select count(*)::int n from buzon_plantilla_versiones where institucion_id is null`)).n === 14);

// ---- Respaldo y restauración ----
r = await como('adm', 'select public.respaldo_completo() txt');
const resp = JSON.parse(r.rows?.[0]?.txt ?? '{}');
const T = resp.tablas ?? {};
t('respaldo incluye las 5 tablas nuevas', ['buzon_plantillas', 'buzon_plantilla_versiones', 'buzon_difusiones', 'buzon_difusion_secciones', 'buzon_difusion_destinos'].every(k => Array.isArray(T[k])));
t('respaldo: solo lo propio del colegio (2 plantillas, 1 versión) y 11 difusiones',
  T.buzon_plantillas?.length === 2 && T.buzon_plantilla_versiones?.length === 1 && T.buzon_difusiones?.length === 11, `${T.buzon_plantillas?.length} ${T.buzon_plantilla_versiones?.length} ${T.buzon_difusiones?.length}`);
const dir = fs.mkdtempSync('/tmp/pgt/mensajes-');
fs.writeFileSync(`${dir}/respaldo.json`, r.rows[0].txt);
execFileSync('node', [`${repo}/scripts/restaurar-respaldo.mjs`, `${dir}/respaldo.json`], { encoding: 'utf8' });
const B = await base(false);
let errB = ''; try { await B.exec(fs.readFileSync(`${dir}/respaldo.restaurar.sql`, 'utf8')); } catch (x) { errB = x.message; }
t('restauración en una base vacía sin errores', errB === '', errB);
const cuenta = async (dbx, tabla) => (await dbx.query(`select count(*)::int n from ${tabla}`)).rows[0].n;
for (const tb of ['buzon_mensajes', 'buzon_plantillas', 'buzon_plantilla_versiones', 'buzon_difusiones', 'buzon_difusion_secciones', 'buzon_difusion_destinos'])
  t(`restaurada: ${tb} con las mismas filas`, await cuenta(B, tb) === await cuenta(db, tb), `${await cuenta(B, tb)} vs ${await cuenta(db, tb)}`);
const huellaMsg = async (dbx) => (await dbx.query(`select md5(string_agg(row(m.id, m.cuerpo, m.plantilla_version_id, m.variables)::text, '|' order by m.id)) h from buzon_mensajes m`)).rows[0].h;
t('restaurada: mensajes idénticos (texto, versión y datos)', await huellaMsg(B) === await huellaMsg(db));
fs.rmSync(dir, { recursive: true, force: true });

// ---- Todas las tablas públicas con RLS ----
const sinRls = (await db.query(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`)).rows;
t('todas las tablas públicas con RLS', sinRls.length === 0, JSON.stringify(sinRls));
const sinIndice = (await db.query(`
  select c.conrelid::regclass::text tabla, c.conname from pg_constraint c
   where c.contype = 'f' and c.conrelid::regclass::text like '%buzon_%'
     and not exists (select 1 from pg_index i where i.indrelid = c.conrelid
                     and (i.indkey::int2[])[0:cardinality(c.conkey) - 1] = c.conkey)`)).rows;
t('todas las llaves foráneas del buzón con índice', sinIndice.length === 0, JSON.stringify(sinIndice));

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
