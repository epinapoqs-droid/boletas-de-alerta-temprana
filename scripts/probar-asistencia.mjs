// Pruebas del módulo de asistencia + ATO automático en PGlite (datos ficticios del seed).
// Uso (fuera del repo): mkdir -p ~/pgt && cd ~/pgt && npm i @electric-sql/pglite
//   cp <repo>/scripts/probar-asistencia.mjs . && node probar-asistencia.mjs <repo> <catalogo_materias_por_nivel_v1.2.json>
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
const uid = { d04: 'aaaaaaaa-0000-0000-0000-000000000004', d01: 'aaaaaaaa-0000-0000-0000-000000000001', adm: 'aaaaaaaa-0000-0000-0000-000000000025' };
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

const vinc = await q1(`select count(*)::int n from docentes where auth_user_id is not null`);
t('3 docentes vinculados a Auth', vinc.n === 3);

// ---- Catálogo ----
const cat = fs.readFileSync(catalogo, 'utf8');
let r = await como('d04', `select public.importar_catalogo($1::jsonb, false) r`, [cat]);
t('docente no puede cargar el catálogo', r.error && /administrador/.test(r.error), JSON.stringify(r));
r = await como('adm', `select public.importar_catalogo($1::jsonb, false) r`, [cat]);
t('simulacro del catálogo no escribe', !r.error && (await q1('select count(*)::int n from materias')).n === 0, JSON.stringify(r));
r = await como('adm', `select public.importar_catalogo($1::jsonb, true) r`, [cat]);
const res = r.rows?.[0]?.r;
console.log('    catálogo:', JSON.stringify(res));
t('catálogo aplicado: 27 materias, 12 bloques, sin niveles faltantes', res?.materias === 27 && res?.bloques === 12 && res?.niveles_sin_coincidencia?.length === 0);
const nPlan = (await q1('select count(*)::int n from plan_estudios')).n;
t('plan de estudios cargado', nPlan > 60, String(nPlan));
r = await como('adm', `select public.importar_catalogo($1::jsonb, true) r`, [cat]);
t('cargar el catálogo dos veces no duplica', (await q1('select count(*)::int n from materias')).n === 27 && (await q1('select count(*)::int n from plan_estudios')).n === nPlan);
r = await como('anon', 'select count(*) from materias');
t('anon no lee materias', !!r.error);

// ---- Asignaciones ----
const s74 = await id(`select id from secciones where id_externo = 'SEC-2026-07-4'`);
const s71 = await id(`select id from secciones where id_externo = 'SEC-2026-07-1'`);
const mat = await id(`select id from materias where codigo = 'MAT'`);
const ing = await id(`select id from materias where codigo = 'ING'`);
r = await como('d04', 'select * from public.materias_de_seccion($1)', [s74]);
t('materias de 7-4: las del plan primero (16 del nivel 7 + otras)', r.rows?.length === 27 && r.rows[0].en_plan, JSON.stringify(r).slice(0, 200));
const D04 = await id(`select id from docentes where correo = 'docente04@colegio-prueba.test'`);
const D01 = await id(`select id from docentes where correo = 'docente01@colegio-prueba.test'`);
const darMateria = (d, s, m) => como('adm', 'select public.soporte_asignar_materia($1, $2, $3, true) id', [d, s, m]);
r = await como('d04', 'select public.asignar_materia($1, $2, true) id', [s74, mat]);
t('un docente ya no toma materias por su cuenta (las asigna soporte)', r.code === '42501' && /soporte/.test(r.error), JSON.stringify(r));
r = await darMateria(D04, s74, mat);
const asig = r.rows?.[0]?.id;
t('soporte le asigna Matemática en 7-4 a docente04', !!asig, JSON.stringify(r));
await darMateria(D04, s74, ing);
r = await como('d04', 'select * from public.mis_asignaciones()');
t('mis asignaciones: 2 con 10 estudiantes y 5 lecciones de MAT', r.rows?.length === 2 && r.rows.find(x => x.materia_codigo === 'MAT')?.lecciones_semana === 5 && r.rows[0].estudiantes === 10, JSON.stringify(r.rows));
r = await como('d04', `insert into asistencia_sesiones (institucion_id, asignacion_id, seccion_id, materia_id, fecha, cantidad_lecciones) select institucion_id, id, seccion_id, materia_id, '2026-11-02', 2 from asignaciones limit 1`);
t('no se puede escribir directo en las tablas', r.error && /permission denied/.test(r.error), JSON.stringify(r));

// ---- Sesiones ----
r = await como('d04', `select public.abrir_sesion($1, '2099-01-01', 1, 2) id`, [asig]);
t('fecha futura rechazada', r.error && /futura/.test(r.error));
r = await como('d04', `select public.abrir_sesion($1, '2026-11-02', 99, 2) id`, [asig]);
t('bloque inexistente rechazado', !!r.error);
const abrir = async (f, b = 1, n = 2) => (await como('d04', `select public.abrir_sesion($1, $2, $3, $4) id`, [asig, f, b, n])).rows?.[0]?.id;
const S1 = await abrir('2026-11-02'); const S2 = await abrir('2026-11-04'); const S3 = await abrir('2026-11-06');
t('3 sesiones abiertas', S1 && S2 && S3);
r = await como('d04', `select public.abrir_sesion($1, '2026-11-02', 1, 2) id`, [asig]);
t('no se repite la misma sesión (fecha y bloque)', r.error && /Ya tienes/.test(r.error));
t('lista congelada de 10', (await q1('select count(*)::int n from asistencia_lista where sesion_id = $1', [S1])).n === 10);

const est = async (e) => id(`select id from estudiantes where id_externo = $1`, [e]);
const X = await est('EST-000032');   // sin boleta
const Y = await est('EST-000031');   // con boleta activa ATO-2026-0001
const Z = await est('EST-000033');   // falta solo a una lección
const marcar = (S, filas) => como('d04', 'select public.guardar_asistencia($1, $2::jsonb) n', [S, JSON.stringify(filas)]);
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['AI', 'AI'] }, { estudiante_id: Y, lecciones: ['AI', 'E'] }, { estudiante_id: Z, lecciones: ['AI', 'AI'] }]);
t('guardar asistencia S1 (6 cambios)', r.rows?.[0]?.n === 6, JSON.stringify(r));
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['AI', 'AI'] }]);
t('guardar lo mismo otra vez no cambia nada', r.rows?.[0]?.n === 0, JSON.stringify(r));
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['AI'] }]);
t('cantidad de lecciones distinta rechazada', r.error && /2 lección/.test(r.error));
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['AI', 'X'] }]);
t('estado desconocido rechazado', !!r.error);
r = await marcar(S2, [{ estudiante_id: X, lecciones: ['AI', 'AI'] }, { estudiante_id: Y, lecciones: ['AI', 'AI'] }, { estudiante_id: Z, lecciones: ['T', 'AI'], minutos: [10, null] }]);
r = await marcar(S3, [{ estudiante_id: X, lecciones: ['AI', 'AI'] }, { estudiante_id: Y, lecciones: ['E', 'E'] }, { estudiante_id: Z, lecciones: ['AI', 'AI'] }]);
t('minutos de tardía guardados', (await q1(`select minutos_retraso m from asistencia_excepciones where sesion_id = $1 and estudiante_id = $2 and numero_leccion = 1`, [S2, Z])).m === 10);
r = await como('d04', 'select public.cambiar_lecciones($1, 1)', [S1]);
t('no baja lecciones si hay marcas en la lección 2', r.error && /quedarían fuera/.test(r.error), JSON.stringify(r));

// docente01 no ve ni edita
r = await como('d01', 'select count(*)::int n from asistencia_sesiones');
t('docente01 no ve sesiones ajenas', r.rows?.[0]?.n === 0);
r = await como('d01', 'select public.detalle_sesion($1)', [S1]);
t('docente01 no abre el detalle ajeno', !!r.error);
r = await marcar(S1, []); // d04 ok
r = await como('d01', 'select public.guardar_asistencia($1, $2::jsonb)', [S1, '[]']);
t('docente01 no guarda asistencia ajena', r.error && /Solo el docente/.test(r.error), JSON.stringify(r));

const boletasAntes = (await q1('select count(*)::int n from boletas')).n;
const cerrar = async (S) => (await como('d04', 'select public.cerrar_sesion($1) r', [S]));
r = await cerrar(S1); t('cerrar S1: sin boletas (1.ª ausencia)', r.rows?.[0]?.r?.creadas === 0, JSON.stringify(r));
r = await cerrar(S2); t('cerrar S2: sin boletas (2.ª ausencia)', r.rows?.[0]?.r?.creadas === 0, JSON.stringify(r));
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['P', 'P'] }]);
t('no se edita una sesión cerrada', r.error && /cerrada/.test(r.error));
r = await cerrar(S3);
const rr = r.rows?.[0]?.r;
console.log('    cerrar S3:', JSON.stringify(rr));
t('cerrar S3: 1 boleta creada (X) y 1 alerta agregada (Y); Z no (llegó tarde)', rr?.creadas === 1 && rr?.agregadas === 1, JSON.stringify(r));
const bx = await q1(`select b.estado, b.fecha_activacion, b.observaciones, array_agg(ba.codigo) cod from boletas b join boleta_alertas ba on ba.boleta_id = b.id where b.estudiante_id = $1 group by b.id`, [X]);
t('boleta de X: Activada con indicador 7 y explicación', bx?.estado === 'Activada' && bx.cod.includes(7) && /3 ausencias seguidas en Matemática \(2026-11-02, 2026-11-04, 2026-11-06\)/.test(bx.observaciones), JSON.stringify(bx));
const by = await q1(`select count(*)::int n, bool_or(ba.codigo = 7) c7 from boletas b join boleta_alertas ba on ba.boleta_id = b.id where b.estudiante_id = $1`, [Y]);
t('Y: su boleta abierta ahora tiene el 7 (no se creó otra)', by.c7 && (await q1('select count(*)::int n from boletas where estudiante_id = $1', [Y])).n === 1);
t('Z sin boleta', (await q1('select count(*)::int n from boletas where estudiante_id = $1', [Z])).n === 0);
t('total de boletas +1', (await q1('select count(*)::int n from boletas')).n === boletasAntes + 1);
r = await como('d04', 'select * from public.mis_avisos()');
t('docente04 (guía y quien cerró) tiene 2 avisos, uno por estudiante', r.rows?.length === 2, JSON.stringify(r.rows));
r = await como('d04', 'select public.marcar_avisos_leidos(null) n');
t('marcar avisos leídos', r.rows?.[0]?.n === 2);
r = await como('d01', 'select count(*)::int n from asistencia_avisos');
t('docente01 no ve avisos ajenos', r.rows?.[0]?.n === 0);

// Reabrir, volver a cerrar: no repite
r = await como('d04', 'select public.reabrir_sesion($1, $2)', [S3, 'no']);
t('reabrir sin motivo suficiente rechazado', r.error && /motivo/.test(r.error));
r = await como('d04', 'select public.reabrir_sesion($1, $2)', [S3, 'Corregir una marca']);
t('reabrir con motivo', !r.error, JSON.stringify(r));
r = await marcar(S3, [{ estudiante_id: Z, lecciones: ['P', 'AI'] }]);
t('editar tras reabrir', !r.error);
r = await cerrar(S3);
t('cerrar de nuevo no crea otra boleta', r.rows?.[0]?.r?.creadas === 0 && r.rows?.[0]?.r?.agregadas === 0 && (await q1('select count(*)::int n from boletas')).n === boletasAntes + 1, JSON.stringify(r));
const h = await q1(`select count(*) filter (where accion = 'reabrir' and motivo = 'Corregir una marca')::int re, count(*) filter (where accion = 'cerrar')::int ce from asistencia_historial where sesion_id = $1`, [S3]);
t('historial: reabrir con motivo y 2 cierres', h.re === 1 && h.ce === 2, JSON.stringify(h));

// Justificar en sesión cerrada (el guía), y docente01 no
r = await como('d01', 'select public.justificar_ausencia($1, $2, $3)', [S1, X, 'Cita médica']);
t('docente01 no justifica', !!r.error);
r = await como('d04', 'select public.justificar_ausencia($1, $2, $3) n', [S1, X, 'Cita médica con comprobante']);
t('el docente no hace la justificación oficial', r.error && /auxiliares/.test(r.error), JSON.stringify(r));
r = await como('d04', 'select public.justificar_en_mi_registro($1, $2, $3) n', [S1, X, 'Cita médica']);
t('el docente justifica en su registro propio (2 lecciones)', r.rows?.[0]?.n === 2, JSON.stringify(r));
t('la base oficial no cambia (siguen AI) y no hay historial de justificación', (await q1(`select count(*)::int n from asistencia_excepciones where sesion_id = $1 and estudiante_id = $2 and estado = 'AI'`, [S1, X])).n === 2
  && (await q1(`select count(*)::int n from asistencia_historial where sesion_id = $1 and accion = 'justificar'`, [S1])).n === 0);
r = await como('d01', 'select public.justificar_en_mi_registro($1, $2, $3) n', [S1, X, 'x x x']);
t('otro docente no justifica en el registro ajeno', r.error && /tus propias/.test(r.error));
r = await como('d01', 'select count(*)::int n from asistencia_justif_docente');
t('el registro propio no lo ven otros docentes', r.rows?.[0]?.n === 0);
r = await como('d04', 'select public.detalle_sesion($1) d', [S1]);
t('detalle: justificación propia visible y sin permiso oficial', r.rows?.[0]?.d?.estudiantes?.find(e => e.id === X)?.justif_propia === 'Cita médica' && r.rows[0].d.puedo_justificar === false && r.rows[0].d.puedo_justificar_propio === true);
r = await marcar(S1, [{ estudiante_id: X, lecciones: ['P', 'P'] }]);
t('la sesión sigue cerrada para otros cambios', r.error && /cerrada/.test(r.error));

// Resumen REAC
r = await como('d04', 'select * from public.resumen_asistencia($1)', [asig]);
const rx = r.rows?.find(x => x.estudiante_id === X), rz = r.rows?.find(x => x.estudiante_id === Z);
console.log('    resumen X:', JSON.stringify(rx), '\n    resumen Z:', JSON.stringify(rz));
t('resumen X oficial: 6 lecciones, 6 AI, 0 J, nota 4, racha 3', rx?.lecciones === 6 && rx.ai === 6 && rx.justificadas === 0 && rx.nota === 4 && rx.racha === 3, JSON.stringify(rx));
t('resumen X del docente: 2 justificadas propias, ausentismo 66,67 %', rx?.justificadas_propias === 2 && Number(rx.ausentismo_docente) === 66.67 && Number(rx.ausentismo) === 100, JSON.stringify(rx));
r = await como('d04', 'select public.justificar_en_mi_registro($1, $2, null, true) n', [S1, X]);
t('el docente puede quitar su justificación propia', r.rows?.[0]?.n === 1);
await como('d04', 'select public.justificar_en_mi_registro($1, $2, $3)', [S1, X, 'Cita médica']);
r = await como('d04', 'select * from public.sesiones_de($1)', [asig]);
t('sesiones_de: 3, más reciente primero', r.rows?.length === 3 && String(r.rows[0].fecha).includes('2026') , JSON.stringify(r.rows?.[0]));
r = await como('d04', 'select public.detalle_sesion($1) d', [S3]);
const d = r.rows?.[0]?.d;
t('detalle: 10 estudiantes, lecciones por estudiante y boleta automática listada', d?.estudiantes?.length === 10 && d.estudiantes.find(e => e.id === X)?.lecciones.join() === 'AI,AI' && d.boletas_automaticas.length === 2, JSON.stringify(d?.boletas_automaticas));

// Eliminar: solo abierta nunca cerrada
const S4 = await abrir('2026-11-09');
r = await como('d04', 'select public.eliminar_sesion($1, $2)', [S3, 'x']);
t('no se elimina una sesión cerrada', !!r.error);
r = await como('d04', 'select public.eliminar_sesion($1, $2)', [S4, 'Abierta por error']);
t('eliminar sesión abierta (queda marcada)', !r.error && (await q1('select eliminado_en is not null e from asistencia_sesiones where id = $1', [S4])).e);
t('se puede volver a abrir la misma fecha tras eliminar', !!(await abrir('2026-11-09')));

// Grupo dividido
const ai = await id(`select id from materias where codigo = 'AI'`);
const asigAI = (await darMateria(D04, s74, ai)).rows[0].id;
r = await como('d04', 'select public.definir_grupo($1, $2::uuid[]) n', [asigAI, `{${X},${Y},${Z}}`]);
t('grupo dividido con 3 estudiantes', r.rows?.[0]?.n === 3);
const SG = (await como('d04', `select public.abrir_sesion($1, '2026-11-03', 3, 6) id`, [asigAI])).rows?.[0]?.id;
t('sesión del grupo: lista de 3', (await q1('select count(*)::int n from asistencia_lista where sesion_id = $1', [SG])).n === 3);


// ---- FAE: materia de apoyo de Matemática (otro docente), P roja, racha compartida ----
const fae = await id(`select id from materias where codigo = 'FAE'`);
t('FAE ligada a Matemática por el catálogo', (await q1(`select materia_principal_id = $1 ok from materias where id = $2`, [mat, fae])).ok);
r = await darMateria(D01, s74, fae);
const asigFAE = r.rows?.[0]?.id;
t('soporte le asigna FAE en 7-4 a docente01', !!asigFAE, JSON.stringify(r));
r = await como('d04', 'select * from public.mis_asignaciones()');
const filaMat = r.rows?.find(x => x.materia_codigo === 'MAT');
t('Matemática muestra su apoyo FAE con el docente', /FAE/.test(filaMat?.apoyos ?? '') && filaMat?.es_apoyo === false, JSON.stringify(filaMat?.apoyos));
r = await como('d04', 'select public.cambiar_periodo(2)');
t('un docente no cambia el período del colegio', r.error && /auxiliares/.test(r.error), JSON.stringify(r));
r = await como('adm', 'select public.cambiar_periodo(3)');
t('período fuera de I/II rechazado', r.error && /I o II/.test(r.error));
r = await como('adm', 'select public.cambiar_periodo(2)');
t('el admin pasa el colegio al II Período', !r.error, JSON.stringify(r));
r = await como('d04', 'select * from public.mis_asignaciones()');
t('las materias muestran el II Período del colegio', r.rows?.find(x => x.id === asig)?.periodo_actual === 2);
const W = await est('EST-000034'), V = await est('EST-000035');
const M1 = await abrir('2026-12-01'), M2 = await abrir('2026-12-02');
r = await marcar(M1, [{ estudiante_id: V, lecciones: ['PN', 'P'] }]);
t('la P roja no existe en Matemática', r.error && /apoyo/.test(r.error), JSON.stringify(r));
await marcar(M1, [{ estudiante_id: W, lecciones: ['AI', 'AI'] }]); await marcar(M2, [{ estudiante_id: W, lecciones: ['AI', 'AI'] }]);
r = await cerrar(M1); r = await cerrar(M2);
t('sesiones nuevas quedan en el II Período', (await q1('select periodo from asistencia_sesiones where id = $1', [M1])).periodo === 2 && (await q1('select periodo from asistencia_sesiones where id = $1', [S1])).periodo === 1);
t('2 ausencias en Matemática: todavía sin boleta para W', (await q1('select count(*)::int n from boletas where estudiante_id = $1', [W])).n === 0);
const F1 = (await como('d01', `select public.abrir_sesion($1, '2026-12-03', 5, 1) id`, [asigFAE])).rows?.[0]?.id;
r = await como('d01', 'select public.guardar_asistencia($1, $2::jsonb) n', [F1, JSON.stringify([{ estudiante_id: W, lecciones: ['AI'] }, { estudiante_id: V, lecciones: ['PN'] }])]);
t('FAE acepta la P roja', r.rows?.[0]?.n === 2, JSON.stringify(r));
r = await como('d04', 'select public.detalle_sesion($1) d', [F1]);
t('el guía/encargado ve la sesión de FAE (es_apoyo, principal Matemática)', r.rows?.[0]?.d?.es_apoyo === true && r.rows[0].d.materia_principal === 'Matemática', JSON.stringify(r).slice(0, 200));
await como('d04', 'select public.marcar_avisos_leidos(null)');
r = await como('d01', 'select public.cerrar_sesion($1) r', [F1]);
t('cerrar FAE: 3.ª ausencia seguida (2 Mat + 1 FAE) activa la boleta de W', r.rows?.[0]?.r?.creadas === 1, JSON.stringify(r));
const bw = await q1(`select b.observaciones o from boletas b join boleta_alertas ba on ba.boleta_id = b.id and ba.codigo = 7 where b.estudiante_id = $1`, [W]);
t('la boleta habla de Matemática con las 3 fechas', /3 ausencias seguidas en Matemática \(2026-12-01, 2026-12-02, 2026-12-03\)/.test(bw?.o ?? ''), JSON.stringify(bw));
r = await como('d04', 'select * from public.mis_avisos() where not leido');
t('aviso al docente de Matemática (encargado y guía)', r.rows?.length === 1, JSON.stringify(r.rows));
r = await como('d01', 'select * from public.mis_avisos() where not leido');
t('aviso a quien cerró la sesión de FAE', r.rows?.length === 1);
r = await como('d04', 'select * from public.resumen_asistencia($1, 2)', [asig]);
const rw = r.rows?.find(x => x.estudiante_id === W), rv = r.rows?.find(x => x.estudiante_id === V);
console.log('    resumen Mat II período W:', JSON.stringify(rw), '\n    resumen Mat dic V:', JSON.stringify(rv));
t('Matemática suma FAE: W 5 lecciones (1 de FAE), 5 AI, racha 3', rw?.lecciones === 5 && rw.lecciones_apoyo === 1 && rw.ai === 5 && rw.racha === 3, JSON.stringify(rw));
t('el docente de Matemática ve la P roja de V (1) y cuenta como presente', rv?.sin_trabajar === 1 && rv.presentes === 5 && rv.nota === 5, JSON.stringify(rv));
r = await como('d04', 'select * from public.resumen_asistencia($1, 1)', [asig]);
const rw1 = r.rows?.find(x => x.estudiante_id === W);
t('el I Período no incluye las sesiones del II', rw1?.lecciones === 6 && rw1.lecciones_apoyo === 0, JSON.stringify(rw1));
r = await como('d04', 'select * from public.resumen_asistencia($1)', [asig]);
t('todo el año suma los dos períodos (W: 6 + 5)', r.rows?.find(x => x.estudiante_id === W)?.lecciones === 11);
r = await como('d01', 'select * from public.resumen_asistencia($1)', [asigFAE]);
t('el resumen de FAE solo cuenta FAE', r.rows?.find(x => x.estudiante_id === V)?.lecciones === 1, JSON.stringify(r.rows?.[0]));
r = await como('d01', 'select * from public.resumen_asistencia($1)', [asig]);
t('docente01 no ve el resumen de Matemática de otro', !!r.error);


// ---- Auxiliares: llevan la asistencia del colegio ----
uid.aux = 'aaaaaaaa-0000-0000-0000-000000000002';
await db.query('insert into auth.users (id, email) values ($1, $2)', [uid.aux, 'docente02@colegio-prueba.test']);
r = await como('aux', 'select * from public.mis_asignaciones(true)');
t('sin permiso de auxiliar no ve todo el colegio', r.error && /auxiliares/.test(r.error));
r = await como('d04', `update docentes set es_auxiliar = true where id_externo = 'DOC-0004' returning id`);
t('un docente no se pone el permiso de auxiliar', !!r.error || !r.rows?.length, JSON.stringify(r));
await db.query(`update docentes set es_auxiliar = true where id_externo = 'DOC-0002'`);
r = await como('aux', 'select * from public.mis_asignaciones(true)');
t('el auxiliar ve todas las materias del colegio con su docente', r.rows?.length === 4 && r.rows.some(x => x.materia_codigo === 'FAE' && x.docente && !x.mia), JSON.stringify(r.rows?.map(x => [x.materia_codigo, x.docente])));
r = await como('aux', 'select * from public.resumen_asistencia($1, 2)', [asig]);
t('el auxiliar ve el resumen de Matemática con la P roja', r.rows?.find(x => x.estudiante_id === V)?.sin_trabajar === 1, JSON.stringify(r).slice(0, 200));
r = await como('aux', 'select public.justificar_ausencia($1, $2, $3) n', [M1, W, 'Constancia médica entregada en la dirección']);
t('el auxiliar hace la justificación oficial en una sesión ajena y cerrada', r.rows?.[0]?.n === 2 && (await q1(`select count(*)::int n from asistencia_excepciones where sesion_id = $1 and estudiante_id = $2 and estado = 'J'`, [M1, W])).n === 2, JSON.stringify(r));
t('la justificación oficial queda en el historial con su motivo', (await q1(`select count(*)::int n from asistencia_historial where sesion_id = $1 and accion = 'justificar' and motivo like 'Constancia%'`, [M1])).n === 2);
r = await como('aux', 'select public.guardar_asistencia($1, $2::jsonb)', [SG, JSON.stringify([{ estudiante_id: X, lecciones: Array(6).fill('AI') }])]);
t('el auxiliar no pasa lista por otro docente', r.error && /Solo el docente/.test(r.error), JSON.stringify(r));
r = await como('aux', 'select public.cambiar_periodo(1)');
t('el auxiliar cambia el período del colegio', !r.error && (await q1('select periodo_actual p from asistencia_ajustes')).p === 1);
r = await como('d01', 'select * from public.mis_asignaciones(true)');
t('un docente común no ve todo el colegio', !!r.error);

// Admin ve todo; respaldo incluye las tablas nuevas
r = await como('adm', 'select count(*)::int n from asistencia_sesiones');
t('admin ve todas las sesiones', r.rows?.[0]?.n === 9, JSON.stringify(r));
r = await como('adm', 'select public.respaldo_completo() txt');
const resp = JSON.parse(r.rows?.[0]?.txt ?? '{}');
t('respaldo completo trae asistencia (sesiones 9, excepciones, historial)', resp.tablas?.asistencia_sesiones?.length === 9 && resp.tablas.asistencia_excepciones.length > 0 && resp.tablas.asistencia_historial.length > 0 && resp.tablas.materias.length === 27 && resp.tablas.asistencia_ajustes?.length === 1 && resp.tablas.asistencia_justif_docente?.length === 1);
fs.writeFileSync('/tmp/pgt/respaldo-prueba.json', r.rows[0].txt);

console.log(`\n${ok} correctas, ${mal} con error`);
process.exit(mal ? 1 : 0);
