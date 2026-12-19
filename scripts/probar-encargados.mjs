// Pruebas de encargados (padres de familia) y buzón en PGlite (datos ficticios del seed).
// Uso (fuera del repo): mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-encargados.mjs . && node probar-encargados.mjs <repo> <catalogo_materias_por_nivel_v1.2.json>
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
const uid = {
  d04: 'aaaaaaaa-0000-0000-0000-000000000004', d01: 'aaaaaaaa-0000-0000-0000-000000000001',
  d02: 'aaaaaaaa-0000-0000-0000-000000000002', adm: 'aaaaaaaa-0000-0000-0000-000000000025',
  fam: 'bbbbbbbb-0000-0000-0000-000000000001', fam2: 'bbbbbbbb-0000-0000-0000-000000000002',
  raro: 'cccccccc-0000-0000-0000-000000000001',
};
for (const [k, n] of [['d04', '04'], ['d01', '01'], ['d02', '02'], ['adm', '25']])
  await db.query('insert into auth.users (id, email) values ($1, $2)', [uid[k], `docente${n}@colegio-prueba.test`]);
await db.query(`update docentes set es_auxiliar = true where id_externo = 'DOC-0002'`);   // docente02 = auxiliar

async function como(quien, sql, p = []) {
  await db.exec('reset role');
  if (quien === 'anon') await db.exec('set role anon');
  else { await db.exec('set role authenticated'); await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid[quien]]); }
  try { const r = await db.query(sql, p); return { rows: r.rows }; }
  catch (e) { return { error: e.message, code: e.code }; }
  finally { await db.exec('reset role'); }
}
const id = async (sql, p) => (await q1(sql, p))?.id;
const est = async (e) => id(`select id from estudiantes where id_externo = $1`, [e]);

// ---- Asistencia de base: 7-4, Matemática (docente04) con FAE (docente01) ----
await como('adm', `select public.importar_catalogo($1::jsonb, true)`, [fs.readFileSync(catalogo, 'utf8')]);
const s74 = await id(`select id from secciones where id_externo = 'SEC-2026-07-4'`);
const mat = await id(`select id from materias where codigo = 'MAT'`);
const fae = await id(`select id from materias where codigo = 'FAE'`);
// Las materias las asigna soporte (fase 4 del panel de soporte, 19/12/2026).
const docId = async n => (await q1(`select id from docentes where correo = $1`, [`docente${n}@colegio-prueba.test`])).id;
const darMateria = async (n, s, m) => (await como('adm', 'select public.soporte_asignar_materia($1, $2, $3, true) id', [await docId(n), s, m])).rows[0].id;
const asig = await darMateria('04', s74, mat);
const asigFAE = await darMateria('01', s74, fae);
const X = await est('EST-000032'), Y = await est('EST-000031'), H = await est('EST-000033');   // H = hermano de X
const otro = await id(`select st.id from estudiantes st join matriculas m on m.estudiante_id = st.id and m.vigente join secciones s on s.id = m.seccion_id where s.id_externo = 'SEC-2026-07-1' limit 1`);
const abrir = async (q, a, f, n) => (await como(q, `select public.abrir_sesion($1, $2, 1, $3) id`, [a, f, n])).rows?.[0]?.id;
const S1 = await abrir('d04', asig, '2026-11-02', 2);
await como('d04', 'select public.guardar_asistencia($1, $2::jsonb)', [S1, JSON.stringify([{ estudiante_id: X, lecciones: ['AI', 'T'], minutos: [null, 5] }])]);
await como('d04', 'select public.cerrar_sesion($1)', [S1]);
const S2 = await abrir('d04', asig, '2026-11-04', 2);
await como('d04', 'select public.guardar_asistencia($1, $2::jsonb)', [S2, JSON.stringify([{ estudiante_id: X, lecciones: ['AI', 'AI'] }])]);
await como('d04', 'select public.cerrar_sesion($1)', [S2]);
const SF = await abrir('d01', asigFAE, '2026-11-05', 1);
await como('d01', 'select public.guardar_asistencia($1, $2::jsonb)', [SF, JSON.stringify([{ estudiante_id: X, lecciones: ['PN'] }])]);
await como('d01', 'select public.cerrar_sesion($1)', [SF]);
const S3 = await abrir('d04', asig, '2026-11-06', 2);   // abierta: la familia no la ve
await como('d04', 'select public.guardar_asistencia($1, $2::jsonb)', [S3, JSON.stringify([{ estudiante_id: X, lecciones: ['AI', 'AI'] }])]);
await como('d04', 'select public.justificar_en_mi_registro($1, $2, $3)', [S2, X, 'Me avisó la mamá']);
t('preparación: 3 sesiones confirmadas y 1 abierta', (await q1(`select count(*) filter (where estado = 'cerrada')::int c, count(*) filter (where estado = 'abierta')::int a from asistencia_sesiones`)).c === 3);

// ---- Administración de encargados ----
const ficha = { cedula: '012340567', nombre: 'Ana', apellido1: 'Mora', apellido2: 'Solís', telefono: '8888-0000', parentesco: 'madre', estudiante_id: X };
let r = await como('d04', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify(ficha)]);
t('un docente (no auxiliar) no crea encargados', r.error && /auxiliares/.test(r.error), JSON.stringify(r));
r = await como('d04', 'select * from public.encargados_del_colegio()');
t('un docente no ve la lista de encargados', !!r.error);
for (const mala of ['1-2345-0678', '12345 678', '12345678', '1234567890123', 'abc123456'])
  { r = await como('d02', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify({ ...ficha, cedula: mala })]);
    t(`cédula rechazada: "${mala}"`, r.error && /formato oficial/.test(r.error), JSON.stringify(r)); }
r = await como('d02', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify(ficha)]);
const E1 = r.rows?.[0]?.id;
t('el auxiliar crea el encargado de X', !!E1, JSON.stringify(r));
const e1 = await q1('select * from encargados where id = $1', [E1]);
t('cédula guardada con el cero inicial', e1.cedula === '012340567');
t('correo interno de la cuenta', e1.correo_login === '012340567@familia.boletas-ato.invalid' && e1.auth_user_id === null);
t('nombre completo armado', e1.nombre_completo === 'Ana Mora Solís');
r = await como('adm', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify({ ...ficha, estudiante_id: H, parentesco: 'madre' })]);
t('misma cédula = mismo encargado (hermano H)', r.rows?.[0]?.id === E1, JSON.stringify(r));
t('una sola fila del encargado', (await q1('select count(*)::int n from encargados')).n === 1);
r = await como('adm', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify({ ...ficha, estudiante_id: otro })]);
t('estudiante de otra sección también (el admin ve todo el colegio)', !r.error);
await como('adm', 'select public.quitar_encargado($1)', [otro]);
t('quitar encargado: el vínculo queda cerrado, no se borra', (await q1('select count(*)::int n from encargado_estudiante where estudiante_id = $1 and hasta is not null', [otro])).n === 1);
r = await como('adm', 'select * from public.encargados_del_colegio()');
const filaX = r.rows?.find(x => x.estudiante_id === X);
t('lista del colegio: X con su encargada y 2 estudiantes a cargo', filaX?.cedula === '012340567' && filaX?.hermanos === 2 && filaX?.tiene_cuenta === false, JSON.stringify(filaX));
t('lista del colegio: los 250 estudiantes activos', r.rows?.length === 250, String(r.rows?.length));
r = await como('d02', `insert into encargados (institucion_id, cedula, nombre, correo_login) select institucion_id, '111111111', 'x', 'x@y.z' from docentes limit 1`);
t('no se escribe directo en encargados', r.error && /permission denied/.test(r.error));

// Una cuenta por estudiante: otro encargado para X reemplaza al anterior.
r = await como('d02', 'select public.guardar_encargado($1::jsonb) id', [JSON.stringify({ ...ficha, cedula: '301230456', nombre: 'Luis', estudiante_id: Y, parentesco: 'padre' })]);
const E2 = r.rows?.[0]?.id;
t('encargado de Y creado', !!E2);
t('índice: un encargado vigente por estudiante', (await q1('select count(*)::int n from encargado_estudiante where estudiante_id = $1 and hasta is null', [X])).n === 1);

// ---- Cuenta: el usuario de Auth se vincula por el correo interno ----
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.fam, '012340567@familia.boletas-ato.invalid']);
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.fam2, '301230456@familia.boletas-ato.invalid']);
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.raro, 'alguien@otro.test']);
t('cuenta de Auth vinculada al encargado', (await q1('select auth_user_id from encargados where id = $1', [E1])).auth_user_id === uid.fam);

// ---- Portal de la familia ----
r = await como('fam', 'select public.familia_yo() y');
const yo = r.rows?.[0]?.y;
t('familia_yo: nombre, 2 estudiantes (X y H), período y regla del buzón', yo?.nombre === 'Ana Mora Solís' && yo?.estudiantes?.length === 2 && yo?.respuestas_por_mensaje === 1 && yo?.periodo_actual === 1, JSON.stringify(yo));
r = await como('raro', 'select public.familia_yo()');
t('un usuario sin encargado ni docente no entra al portal', r.error && /no está registrada/.test(r.error));
r = await como('fam', 'select * from public.familia_asistencia($1)', [X]);
const fm = r.rows?.[0];
console.log('    asistencia de X:', JSON.stringify(r.rows));
t('familia ve 1 materia (Matemática incluye FAE)', r.rows?.length === 1 && fm?.materia === 'Matemática', JSON.stringify(r));
t('solo sesiones confirmadas: 5 lecciones (2+2+1 FAE), la abierta no cuenta', fm?.lecciones === 5);
t('3 AI oficiales (la justificación del docente no cambia lo oficial)', fm?.ausencias_injustificadas === 3 && fm?.justificadas === 0, JSON.stringify(fm));
t('la P roja cuenta como presente: 1 presente (PN) y 1 tardía aparte', fm?.presentes === 1 && fm?.tardias === 1, JSON.stringify(fm));
t('ausentismo 60 %', Number(fm?.ausentismo) === 60);
r = await como('fam', 'select * from public.familia_ausencias($1)', [X]);
t('detalle por fecha: 2 sesiones (sin la FAE de P roja ni la abierta)', r.rows?.length === 2 && !r.rows.some(x => x.fecha === '2026-11-06'), JSON.stringify(r.rows));
r = await como('fam', 'select * from public.familia_asistencia($1)', [Y]);
t('la familia no ve a un estudiante ajeno', r.error && /acceso/.test(r.error));
r = await como('fam', 'select * from public.familia_asistencia($1)', [otro]);
t('ni al estudiante que ya no tiene a cargo', !!r.error);
r = await como('fam', 'select public.justificar_en_mi_registro($1, $2, $3)', [S1, X, 'x']);
t('la familia no justifica', !!r.error);
for (const tabla of ['boletas', 'boleta_alertas', 'estudiantes', 'docentes', 'asistencia_sesiones', 'asistencia_excepciones', 'asistencia_justif_docente', 'secciones'])
  { r = await como('fam', `select count(*)::int n from ${tabla}`); t(`familia no lee ${tabla}`, r.rows?.[0]?.n === 0 || !!r.error, JSON.stringify(r)); }
r = await como('fam', 'select count(*)::int n from encargados');
t('familia solo lee su propia fila de encargado', r.rows?.[0]?.n === 1);
r = await como('fam', 'select public.detalle_sesion($1)', [S1]);
t('familia no abre el detalle de una sesión', !!r.error);
r = await como('fam', 'select * from public.mis_asignaciones()');
t('familia no tiene asignaciones', !!r.error);

// Cuenta desactivada
await como('d02', 'select public.estado_encargado($1, false)', [E1]);
r = await como('fam', 'select public.familia_yo()');
t('encargado desactivado no ve nada', !!r.error);
await como('d02', 'select public.estado_encargado($1, true)', [E1]);

// ---- Buzón ----
r = await como('d04', 'select public.encargado_de($1) e', [X]);
t('el docente ve el nombre del encargado de su estudiante', r.rows?.[0]?.e?.nombre === 'Ana Mora Solís' && r.rows[0].e.tiene_cuenta === true, JSON.stringify(r));
r = await como('d04', 'select public.encargado_de($1) e', [otro]);
t('pero no el de un estudiante de otra sección', !!r.error);
r = await como('d04', 'select public.buzon_escribir($1, $2, $3) h', [otro, 'Hola', 'Mensaje']);
t('no escribe a la familia de un estudiante ajeno', r.error && /tus secciones/.test(r.error), JSON.stringify(r));
r = await como('d04', 'select public.buzon_escribir($1, $2, $3) h', [X, 'Ausencias en Matemática', 'Buenas, X faltó el lunes y el miércoles.']);
const HILO = r.rows?.[0]?.h;
t('docente04 escribe a la encargada de X', !!HILO, JSON.stringify(r));
r = await como('d04', 'select public.buzon_escribir($1, $2, $3) h', [X, '', 'x']);
t('hilo nuevo sin asunto rechazado', !!r.error);
r = await como('d04', 'select public.buzon_escribir($1, $2, $3) h', [X, 'x', 'a'.repeat(2001)]);
t('mensaje de más de 2000 caracteres rechazado', r.error && /2000/.test(r.error));
r = await como('fam', 'select public.buzon_no_leidos() n');
t('la familia tiene 1 no leído', r.rows?.[0]?.n === 1);
r = await como('fam', 'select * from public.buzon_mis_hilos()');
t('la familia ve el hilo, con quién y que puede responder', r.rows?.length === 1 && r.rows[0].puede_responder === true && r.rows[0].no_leidos === 1, JSON.stringify(r.rows));
r = await como('fam', 'select public.buzon_hilo($1) h', [HILO]);
t('abrir el hilo muestra el mensaje', r.rows?.[0]?.h?.mensajes?.length === 1);
t('y lo marca como leído', (await como('fam', 'select public.buzon_no_leidos() n')).rows[0].n === 0);
r = await como('fam', 'select public.buzon_escribir($1, $2, $3) h', [X, 'Hola', 'Quiero hablar']);
t('la familia no inicia conversaciones', !!r.error, JSON.stringify(r));
r = await como('fam', 'select public.buzon_responder($1, $2) id', [HILO, 'Gracias, estuvo enfermo.']);
t('la familia responde 1 vez', !!r.rows?.[0]?.id, JSON.stringify(r));
r = await como('fam', 'select public.buzon_responder($1, $2) id', [HILO, 'Otra cosa']);
t('segunda respuesta rechazada', r.error && /Ya respondiste/.test(r.error), JSON.stringify(r));
r = await como('fam', 'select * from public.buzon_mis_hilos()');
t('ya no puede responder', r.rows?.[0]?.puede_responder === false);
r = await como('d04', 'select public.buzon_no_leidos() n');
t('el docente tiene 1 respuesta sin leer', r.rows?.[0]?.n === 1);
r = await como('d04', 'select public.buzon_escribir(null, null, $1, $2) h', ['Gracias por avisar.', HILO]);
t('el docente sigue el mismo hilo', r.rows?.[0]?.h === HILO, JSON.stringify(r));
r = await como('fam', 'select public.buzon_responder($1, $2) id', [HILO, 'De nada']);
t('con un mensaje nuevo del docente, puede responder otra vez', !!r.rows?.[0]?.id, JSON.stringify(r));
r = await como('fam2', 'select public.buzon_hilo($1)', [HILO]);
t('otra familia no abre el hilo', !!r.error);
r = await como('fam2', 'select public.buzon_responder($1, $2)', [HILO, 'x']);
t('otra familia no responde en el hilo', !!r.error);
r = await como('fam2', 'select count(*)::int n from buzon_mensajes');
t('otra familia no lee mensajes ajenos', r.rows?.[0]?.n === 0);
for (const q of ['d01', 'adm', 'd02']) {
  r = await como(q, 'select count(*)::int n from buzon_mensajes');
  t(`${q} (guía/FAE, admin, auxiliar) no lee los mensajes de docente04`, r.rows?.[0]?.n === 0, JSON.stringify(r));
  r = await como(q, 'select public.buzon_hilo($1)', [HILO]);
  t(`${q} no abre el hilo`, !!r.error);
}
r = await como('d04', 'select count(*)::int n from buzon_mensajes');
t('docente04 lee los 4 mensajes de su hilo', r.rows?.[0]?.n === 4);
r = await como('d04', `update buzon_mensajes set cuerpo = 'x'`);
t('los mensajes no se editan', !!r.error);
r = await como('d01', 'select public.buzon_escribir(null, null, $1, $2)', ['me meto', HILO]);
t('otro docente no escribe en un hilo ajeno', !!r.error);

// Regla del buzón cambiable
r = await como('d02', 'select public.cambiar_ajustes_buzon(0)');
t('el auxiliar no cambia la regla del buzón', !!r.error);
r = await como('adm', 'select public.cambiar_ajustes_buzon(0)');
t('el admin pone el buzón en solo lectura', !r.error);
await como('d04', 'select public.buzon_escribir(null, null, $1, $2)', ['Otro aviso', HILO]);
r = await como('fam', 'select public.buzon_responder($1, $2)', [HILO, 'x']);
t('en solo lectura la familia no responde', r.error && /solo de lectura/.test(r.error), JSON.stringify(r));
await como('adm', 'select public.cambiar_ajustes_buzon(2)');
r = await como('fam', 'select public.buzon_responder($1, $2)', [HILO, 'uno']);
const r2 = await como('fam', 'select public.buzon_responder($1, $2)', [HILO, 'dos']);
const r3 = await como('fam', 'select public.buzon_responder($1, $2)', [HILO, 'tres']);
t('con la regla en 2: dos respuestas sí, la tercera no', !r.error && !r2.error && !!r3.error);

// Cambio de encargado: la familia anterior pierde acceso al estudiante y sus hilos viejos siguen siendo suyos
await como('d02', 'select public.guardar_encargado($1::jsonb)', [JSON.stringify({ ...ficha, cedula: '301230456', nombre: 'Luis', estudiante_id: X, parentesco: 'padre' })]);
r = await como('fam', 'select * from public.familia_asistencia($1)', [X]);
t('cambio de encargado: la anterior ya no ve a X', !!r.error);
r = await como('fam2', 'select * from public.familia_asistencia($1)', [X]);
t('el nuevo encargado sí lo ve', !r.error && r.rows.length === 1);
r = await como('d04', 'select public.buzon_escribir($1, $2, $3) h', [X, 'Nuevo', 'Para el papá']);
const H2 = r.rows?.[0]?.h;
t('un hilo nuevo va al encargado vigente', (await q1('select encargado_id from buzon_hilos where id = $1', [H2])).encargado_id === E2);

// anon
for (const tabla of ['encargados', 'encargado_estudiante', 'buzon_hilos', 'buzon_mensajes', 'buzon_ajustes'])
  { r = await como('anon', `select count(*) from ${tabla}`); t(`anon no lee ${tabla}`, !!r.error); }
r = await como('anon', 'select public.familia_yo()');
t('anon no llama al portal', !!r.error);

// Respaldo
r = await como('adm', 'select public.respaldo_completo() j');
const resp = JSON.parse(r.rows?.[0]?.j ?? '{}');
t('respaldo: incluye encargados (sin auth_user_id), vínculos, ajustes, hilos y mensajes',
  resp.tablas?.encargados?.length === 2 && !('auth_user_id' in resp.tablas.encargados[0]) && resp.tablas.encargado_estudiante.length >= 4
  && resp.tablas.buzon_ajustes.length === 1 && resp.tablas.buzon_hilos.length === 2 && resp.tablas.buzon_mensajes.length >= 8, JSON.stringify(Object.keys(resp.tablas ?? {})));

// Tablas sin RLS
r = await q1(`select count(*)::int n from pg_tables where schemaname = 'public' and not rowsecurity`);
t('todas las tablas públicas con RLS', r.n === 0);

console.log(`\n${ok} bien, ${mal} mal`);
process.exit(mal ? 1 : 0);
