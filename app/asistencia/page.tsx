// @skill: asistencia-por-excepciones
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import AppShell from '@/app/components/app-shell';
import Link from 'next/link';
import { AlertTriangle, Bell, BookOpen, CalendarDays, Check, ChevronDown, CircleCheck, CircleX, ClipboardCheck, Clock, DoorOpen, FileCheck, Lock, Plus, RotateCcw, Save, ShieldAlert, Trash2, UserPlus, Users, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ESTADO_INFO, contarLecciones, fechaLarga, horarioDe, hoyCR, leccionesOcupadas, letra, maxLecciones, nombreRango, siguiente,
  type Asignacion, type Aviso, type Bloque, type DetalleSesion, type Estado, type EstudianteSesion, type MateriaSeccion, type ResumenFila, type SesionFila,
} from '@/lib/asistencia';

type SeccionMia = { id: string; nombre: string; nivel: string; mia: boolean };
type Vista = 'asistencia' | 'pasar' | 'resumen';
type Base = { asignaciones: Asignacion[]; avisos: Aviso[]; bloques: Bloque[]; secciones: SeccionMia[]; lleva: boolean };

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) {
    if (/JWT|sesión/i.test(error.message) && error.code === 'PGRST301') window.location.assign('/login');
    throw new Error(error.message || 'Ocurrió un error con la base de datos.');
  }
  return data as T;
}
// lleva = administrador o auxiliar (llevan la asistencia del colegio: ven todo, justifican, cambian el período).
async function cargarBase(todas = false): Promise<Base> {
  const sb = createClient();
  const me = await fetch('/api/me', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).catch(() => ({})) as { es_admin?: boolean; es_auxiliar?: boolean };
  const lleva = !!(me.es_admin || me.es_auxiliar);
  const [asignaciones, avisos, bloques, secciones] = await Promise.all([
    rpc<Asignacion[]>('mis_asignaciones', { p_todas: todas && lleva }),
    rpc<Aviso[]>('mis_avisos'),
    sb.from('bloques_horario').select('numero, hora_inicio, hora_fin, par').order('numero').then(r => { if (r.error) throw new Error(r.error.message); return (r.data ?? []) as Bloque[]; }),
    rpc<SeccionMia[]>('secciones_para_elegir'),
  ]);
  return { asignaciones, avisos, bloques, secciones: secciones.filter(s => s.mia), lleva };
}
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'Ocurrió un error.';

const traerDetalle = (id: string) => rpc<DetalleSesion>('detalle_sesion', { p_sesion: id });
async function traerMateria(asignacion: string, periodo: number | null) {
  const [s, r] = await Promise.all([rpc<SesionFila[]>('sesiones_de', { p_asignacion: asignacion }), rpc<ResumenFila[]>('resumen_asistencia', { p_asignacion: asignacion, p_periodo: periodo || null })]);
  return { s, r };
}
const periodo = (p: number | null) => p ? `Período ${p}` : 'año';

// Cómo se lee cada estado en la tabla, en «Cambiar» y en los totales.
const CORTO: Record<Estado, string> = { P: 'Presente', PN: 'Presente, no trabajó', T: 'Tardía', AI: 'Ausente', J: 'Justificada', E: 'Escapada' };
const PLURAL: Record<Estado, string> = { P: 'Presentes', PN: 'No trabajaron', T: 'Tardías', AI: 'Ausentes', J: 'Justificadas', E: 'Escapadas' };
const ICONO: Record<Estado, typeof Check> = { P: CircleCheck, PN: CircleCheck, T: Clock, AI: CircleX, J: FileCheck, E: DoorOpen };
const principal = (l: Estado[]): Estado => (['E', 'AI', 'J', 'T', 'PN'] as Estado[]).find(x => l.includes(x)) ?? 'P';
function Pastilla({ estado }: { estado: Estado }) {
  const I = ICONO[estado];
  return <span className={`reg-pastilla ${ESTADO_INFO[estado].clase}`}><I size={17} aria-hidden="true"/> {CORTO[estado]}</span>;
}

// Registro de asistencia: a la izquierda las secciones; a la derecha la sesión con el estado de cada estudiante.
// «Asistencia» muestra y corrige una sesión, «Pasar lista» abre una nueva y «Resumen REAC» suma el período.
// Al confirmar una sesión, la base revisa las 3 ausencias seguidas y activa la boleta ATO sola.
export default function AsistenciaPage() {
  const [base, setBase] = useState<Base>({ asignaciones: [], avisos: [], bloques: [], secciones: [], lleva: false });
  const [todas, setTodas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [asigId, setAsigId] = useState('');
  const [vista, setVista] = useState<Vista>('asistencia');
  const [sesiones, setSesiones] = useState<SesionFila[]>([]);
  const [resumen, setResumen] = useState<ResumenFila[]>([]);
  const [detalle, setDetalle] = useState<DetalleSesion | null>(null);
  const [marcas, setMarcas] = useState<Record<string, Estado[]>>({});
  const [minutos, setMinutos] = useState<Record<string, (number | null)[]>>({});
  const [porLeccion, setPorLeccion] = useState<string[]>([]);
  const [nueva, setNueva] = useState<{ fecha: string; inicio: number | null; cantidad: number }>({ fecha: hoyCR(), inicio: null, cantidad: 1 });
  const [agregar, setAgregar] = useState<{ seccion: string; materias: MateriaSeccion[] } | null>(null);
  const [grupo, setGrupo] = useState<{ estudiantes: { id: string; nombre: string; marcado: boolean }[] } | null>(null);
  // Período que se mira: 1, 2 o 0 = todo el año (solo en el resumen).
  const [periodoVista, setPeriodoVista] = useState<number | null>(null);
  // Qué materia y período ya están en pantalla (mientras no coincida, se está cargando).
  const [listo, setListo] = useState('');
  // Sesión recién abierta que debe quedar elegida al recargar.
  const preferida = useRef('');

  const asig = base.asignaciones.find(a => a.id === asigId) ?? null;
  const clave = `${asigId}|${periodoVista ?? ''}`;
  const trayendo = !!asigId && listo !== clave;
  const verProja = !!asig && (!!asig.apoyos || asig.es_apoyo || resumen.some(r => r.sin_trabajar > 0));
  const noLeidos = base.avisos.filter(a => !a.leido);
  const delPeriodo = sesiones.filter(s => !periodoVista || s.periodo === periodoVista);
  const sinConfirmar = sesiones.filter(s => s.estado !== 'cerrada');
  const secciones = useMemo(() => {
    const m = new Map<string, { id: string; nombre: string; materias: Asignacion[] }>();
    for (const a of base.asignaciones) { const s = m.get(a.seccion_id); if (s) s.materias.push(a); else m.set(a.seccion_id, { id: a.seccion_id, nombre: a.seccion, materias: [a] }); }
    return [...m.values()];
  }, [base.asignaciones]);
  const deLaSeccion = secciones.find(s => s.id === asig?.seccion_id)?.materias ?? [];

  // Para pasar lista: el docente dice en qué lección empezó y cuántas dio; las horas salen del horario del colegio.
  const ocupadas = leccionesOcupadas(sesiones, nueva.fecha);
  const hayHorario = base.bloques.length > 0;
  const caben = nueva.inicio ? maxLecciones(base.bloques, nueva.inicio, ocupadas) : 0;
  const rango = nueva.inicio && caben ? { inicio: nueva.inicio, cantidad: Math.min(nueva.cantidad, caben) } : null;
  const horario = rango && horarioDe(base.bloques, rango);
  const limpiarNueva = () => setNueva({ fecha: hoyCR(), inicio: null, cantidad: 1 });
  function aplicarBase(b: Base) {
    setBase(b); setCargando(false);
    const primera = b.asignaciones[0];
    if (!b.asignaciones.some(a => a.id === asigId)) { setAsigId(primera?.id ?? ''); limpiarNueva(); }
    setPeriodoVista(prev => prev ?? primera?.periodo_actual ?? null);
  }
  function mostrar(d: DetalleSesion | null) {
    setDetalle(d); setPorLeccion([]);
    setMarcas(Object.fromEntries((d?.estudiantes ?? []).map(e => [e.id, [...e.lecciones]])));
    setMinutos(Object.fromEntries((d?.estudiantes ?? []).map(e => [e.id, [...e.minutos]])));
  }
  useEffect(() => {
    let vivo = true;
    cargarBase().then(b => {
      if (!vivo) return;
      aplicarBase(b);
      // Desde «Mis secciones» (/asistencia?seccion=<id>): abre esa sección en «Pasar lista».
      const pedida = new URLSearchParams(window.location.search).get('seccion');
      const a = pedida ? b.asignaciones.find(x => x.seccion_id === pedida && x.mia) : undefined;
      if (a) { setAsigId(a.id); setPeriodoVista(a.periodo_actual); setVista('pasar'); }
    }).catch(e => { if (vivo) { setError(mensaje(e)); setCargando(false); } });
    return () => { vivo = false; };
    // Solo la primera carga; después recarga `refrescar`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Al cambiar de materia o de período: sus sesiones, su resumen y una sesión a la vista
  // (la recién abierta; si no, la que falta confirmar; si no, la última).
  useEffect(() => {
    if (!asigId) return;
    let vivo = true;
    traerMateria(asigId, periodoVista).then(async ({ s, r }) => {
      const lista = s.filter(x => !periodoVista || x.periodo === periodoVista);
      const elegida = lista.find(x => x.id === preferida.current) ?? lista.find(x => x.estado !== 'cerrada') ?? lista[0];
      const d = elegida ? await traerDetalle(elegida.id) : null;
      if (!vivo) return;
      preferida.current = '';
      setSesiones(s); setResumen(r); mostrar(d); setListo(`${asigId}|${periodoVista ?? ''}`);
    }).catch(e => { if (vivo) { setError(mensaje(e)); setSesiones([]); setResumen([]); mostrar(null); setListo(`${asigId}|${periodoVista ?? ''}`); } });
    return () => { vivo = false; };
  }, [asigId, periodoVista]);

  // El aviso verde se quita solo: queda encima de los controles de arriba.
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(''), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  const editable = !!detalle && detalle.puedo_editar && detalle.estado !== 'cerrada';
  const cambiados = useMemo(() => !detalle ? [] : detalle.estudiantes.filter(e =>
    (marcas[e.id] ?? []).join() !== e.lecciones.join() || (minutos[e.id] ?? []).join() !== e.minutos.join()), [detalle, marcas, minutos]);
  // Cada estudiante cuenta una vez, por su marca más importante.
  const totales = useMemo(() => {
    const c = { P: 0, PN: 0, T: 0, AI: 0, J: 0, E: 0 } as Record<Estado, number>;
    for (const l of Object.values(marcas)) c[principal(l)]++;
    return c;
  }, [marcas]);
  const hayMixtos = Object.values(marcas).some(l => new Set(l).size > 1);

  // Antes de salir de una sesión con marcas sin guardar.
  const puedoSalir = () => !cambiados.length || window.confirm(`Tienes ${cambiados.length} cambio(s) sin guardar en esta lista. ¿Salir sin guardarlos?`);
  function elegirAsignacion(a: Asignacion) {
    if (a.id === asigId || !puedoSalir()) return;
    setAsigId(a.id); setPeriodoVista(a.periodo_actual); limpiarNueva();
    if (!a.mia && vista === 'pasar') setVista('asistencia');
  }
  function elegirPeriodo(p: number) { if (p !== periodoVista && puedoSalir()) setPeriodoVista(p); }
  function verTodas(t: boolean) {
    if (t === todas || !puedoSalir()) return;
    void trabajo('ver', async () => { const b = await cargarBase(t); setTodas(t); aplicarBase(b); setVista(v => v === 'pasar' ? 'asistencia' : v); });
  }

  async function trabajo(etiqueta: string, f: () => Promise<string | void>) {
    setOcupado(etiqueta); setError(''); setAviso('');
    try { const m = await f(); if (m) setAviso(m); }
    catch (e) { setError(mensaje(e)); }
    finally { setOcupado(''); }
  }
  async function refrescar(idSesion?: string) {
    aplicarBase(await cargarBase(todas));
    if (!asigId) return;
    const { s, r } = await traerMateria(asigId, periodoVista);
    setSesiones(s); setResumen(r);
    if (idSesion) mostrar(await traerDetalle(idSesion));
  }
  function verSesion(id: string) {
    if (!puedoSalir()) return;
    void trabajo('det', async () => { mostrar(await traerDetalle(id)); setVista('asistencia'); });
  }

  function marcar(est: string, i: number) {
    if (!editable) return;
    setMarcas(m => { const l = [...(m[est] ?? [])]; l[i] = siguiente(l[i] ?? 'P', detalle?.es_apoyo); return { ...m, [est]: l }; });
  }
  function todo(est: string, e: Estado) {
    if (!editable || !detalle) return;
    setMarcas(m => ({ ...m, [est]: Array(detalle.cantidad_lecciones).fill(e) }));
  }
  async function guardar() {
    if (!detalle || !cambiados.length) return 0;
    const p = cambiados.map(e => ({ estudiante_id: e.id, lecciones: marcas[e.id], minutos: (minutos[e.id] ?? []).map((m, i) => marcas[e.id][i] === 'T' ? m : null) }));
    return rpc<number>('guardar_asistencia', { p_sesion: detalle.id, p });
  }
  function reabrir() {
    if (!detalle) return;
    const motivo = window.prompt('¿Por qué se reabre la sesión? (queda en el historial)'); if (!motivo) return;
    void trabajo('reabrir', async () => { await rpc('reabrir_sesion', { p_sesion: detalle.id, p_motivo: motivo }); await refrescar(detalle.id); return 'Sesión reabierta: ya puedes cambiar la asistencia.'; });
  }
  // Lo que se elige en «Cambiar».
  function cambiar(e: EstudianteSesion, que: string) {
    if (!detalle) return;
    const ids = { p_sesion: detalle.id, p_estudiante: e.id };
    if (que === 'lecciones') setPorLeccion(l => l.includes(e.id) ? l.filter(x => x !== e.id) : [...l, e.id]);
    else if (que === 'reabrir') reabrir();
    else if (que === 'quitar-propia') void trabajo('jp', async () => { await rpc('justificar_en_mi_registro', { ...ids, p_motivo: null, p_quitar: true }); await refrescar(detalle.id); return 'Justificación quitada de tu registro.'; });
    else if (que === 'propia') {
      const motivo = window.prompt(`Justificar a ${e.nombre} en TU registro (no cambia la asistencia oficial; esa la hacen los auxiliares). Motivo:`); if (!motivo) return;
      void trabajo('jp', async () => { const n = await rpc<number>('justificar_en_mi_registro', { ...ids, p_motivo: motivo }); await refrescar(detalle.id); return `${n} lección(es) justificada(s) en tu registro.`; });
    } else if (que === 'oficial') {
      const motivo = window.prompt(`Justificación OFICIAL de ${e.nombre} (cambia la ausencia por justificada en la base y queda en el historial). Motivo:`); if (!motivo) return;
      void trabajo('just', async () => { const n = await rpc<number>('justificar_ausencia', { ...ids, p_motivo: motivo }); await refrescar(detalle.id); return `${n} lección(es) con justificación oficial.`; });
    } else todo(e.id, que as Estado);
  }

  const sinMaterias = !cargando && !base.asignaciones.length;
  const abrirMisMaterias = () => void trabajo('secc', async () => {
    if (!base.secciones.length) throw new Error('Primero marca tus secciones en la pestaña «Secciones» de la página principal.');
    const s = base.secciones[0]; setAgregar({ seccion: s.id, materias: await rpc<MateriaSeccion[]>('materias_de_seccion', { p_seccion: s.id }) });
  });
  const abrirGrupo = () => asig && void trabajo('grupo', async () => {
    const { data, error: e } = await createClient().from('matriculas').select('estudiante_id, estudiantes(nombre_completo, apellido1)').eq('seccion_id', asig.seccion_id).eq('vigente', true);
    if (e) throw new Error(e.message);
    const { data: g } = await createClient().from('asignacion_estudiantes').select('estudiante_id').eq('asignacion_id', asig.id);
    const en = new Set((g ?? []).map(x => x.estudiante_id as string));
    const filas = (data ?? []).map(x => { const est = x.estudiantes as unknown as { nombre_completo: string; apellido1: string } | null; return { id: x.estudiante_id as string, nombre: est?.nombre_completo ?? '', ap: est?.apellido1 ?? '', marcado: en.has(x.estudiante_id as string) }; });
    filas.sort((a, b) => a.ap.localeCompare(b.ap, 'es'));
    setGrupo({ estudiantes: filas });
  });

  return <AppShell active="asistencia">
    <div className="page-heading reg-cabeza"><div><h1>Registro de asistencia</h1><p>Elige una sección y registra la asistencia de tus estudiantes.</p></div>
      {asig && <div className="heading-actions reg-controles">
        <div className="reg-periodos" role="group" aria-label="Período">{[1, 2].map(p => <button key={p} className={`btn ${periodoVista === p ? 'primary' : 'secondary'}`} aria-pressed={periodoVista === p} disabled={!!ocupado} onClick={() => elegirPeriodo(p)}>{periodo(p)}</button>)}</div>
        <label className="reg-sesiones"><CalendarDays size={18} aria-hidden="true"/><span>N.º de sesiones: <b>{trayendo ? '…' : delPeriodo.length}</b></span>
          <select aria-label="Elegir sesión" value={detalle?.id ?? ''} disabled={!!ocupado || trayendo || !delPeriodo.length} onChange={e => verSesion(e.target.value)}>
            {!detalle && <option value="">Sin sesiones</option>}
            {delPeriodo.map(s => <option key={s.id} value={s.id}>{fechaLarga(s.fecha)} · {s.estado === 'cerrada' ? 'confirmada' : 'sin confirmar'}{s.bloque_inicio ? ` · lección ${nombreRango(s.bloque_inicio, s.cantidad_lecciones)}` : ` · ${contarLecciones(s.cantidad_lecciones)}`}{s.estado === 'cerrada' ? ` · ${s.ausentes} ausente(s)` : ''}</option>)}</select></label>
        {asig.mia && <button className="btn secondary" disabled={!!ocupado} onClick={abrirGrupo}><Users size={17}/> Grupo dividido{asig.grupo_dividido ? `: ${asig.en_grupo}` : ''}</button>}
      </div>}</div>

    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button aria-label="Cerrar" onClick={() => setError('')}><X size={15}/></button></div>}
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button aria-label="Cerrar" onClick={() => setAviso('')}><X size={15}/></button></div>}

    {noLeidos.length > 0 && <div className="asis-avisos"><div className="asis-avisos-head"><Bell size={17}/><strong>{noLeidos.length} aviso(s) de boletas ATO por ausencias</strong>
      <button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void trabajo('leer', async () => { await rpc('marcar_avisos_leidos', { p_ids: null }); await refrescar(); })}><Check size={14}/> Marcar como leídos</button>
      <Link className="btn secondary small-btn" href="/?v=boletas"><ShieldAlert size={14}/> Ver boletas</Link></div>
      <ul>{noLeidos.slice(0, 8).map(a => <li key={a.id}><span className={`status-pill ${a.tipo === 'ato_creada' ? 'status-red' : 'status-amber'}`}>{a.tipo === 'ato_creada' ? 'Boleta activada' : 'Alerta agregada'}</span> {a.texto}</li>)}</ul></div>}

    {sinMaterias && <div className="panel"><div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><strong>Todavía no tienes materias</strong>
      <span>{todas ? 'Soporte todavía no ha asignado materias a ningún docente.' : base.lleva ? 'Asigna las materias de cada docente en el Panel de soporte. Si tú también das clases, puedes tomar las tuyas aquí.' : 'Tus materias las asigna soporte (administración, auxiliares o personal administrativo). Si falta alguna, pídesela a ellos.'}</span>
      <div className="row-actions">{base.lleva && <button className="btn primary" disabled={!!ocupado} onClick={abrirMisMaterias}><Plus size={16}/> Elegir mis materias</button>}
        {base.lleva && <button className="btn secondary" disabled={!!ocupado} onClick={() => verTodas(!todas)}>{todas ? 'Ver solo las mías' : 'Ver todo el colegio'}</button>}</div></div></div>}

    {!sinMaterias && <div className="reg">
      <aside className="panel reg-secciones"><h2>Secciones</h2>
        {base.lleva && <div className="reg-ver" role="group" aria-label="Qué secciones ver"><button aria-pressed={!todas} disabled={!!ocupado} onClick={() => verTodas(false)}>Mías</button><button aria-pressed={todas} disabled={!!ocupado} onClick={() => verTodas(true)}>Todo el colegio</button></div>}
        <div className="reg-lista">{cargando && <span className="field-hint">Cargando…</span>}
          {secciones.map(s => { const abiertas = s.materias.reduce((n, a) => n + a.abiertas, 0);
            return <button key={s.id} aria-current={s.id === asig?.seccion_id ? 'true' : undefined} disabled={!!ocupado} onClick={() => { if (s.id !== asig?.seccion_id) elegirAsignacion(s.materias[0]); }}>
              <strong>{s.nombre}</strong>{abiertas > 0 && <span className="reg-pend" title={`${abiertas} sesión(es) sin confirmar`}>{abiertas} <span>sin confirmar</span></span>}</button>; })}</div>
        {base.lleva && <button className="btn secondary small-btn reg-agregar" disabled={!!ocupado} onClick={abrirMisMaterias}><Plus size={15}/> Mis materias</button>}
      </aside>

      {asig && <section className="panel reg-hoja" aria-busy={trayendo}>
        <div className="reg-tabs">
          <button className={`btn ${vista === 'asistencia' ? 'primary' : 'secondary'}`} aria-pressed={vista === 'asistencia'} onClick={() => setVista('asistencia')}><CircleCheck size={18}/> Asistencia</button>
          {asig.mia && <button className={`btn ${vista === 'pasar' ? 'primary' : 'secondary'}`} aria-pressed={vista === 'pasar'} onClick={() => setVista('pasar')}><ClipboardCheck size={18}/> Pasar lista</button>}
          <button className={`btn ${vista === 'resumen' ? 'primary' : 'secondary'}`} aria-pressed={vista === 'resumen'} onClick={() => setVista('resumen')}><Users size={18}/> Resumen REAC</button>
        </div>

        <div className="reg-titulo"><div><h2>{asig.seccion} · {asig.materia}</h2>
            <p>{asig.grupo_dividido ? `Grupo de ${asig.en_grupo} estudiantes` : `${asig.estudiantes} estudiantes`}{asig.lecciones_semana ? ` · ${asig.lecciones_semana} lecc./semana` : ''} · {asig.sesiones} sesión(es)</p>
            {!asig.mia && <p>Docente: {asig.docente}</p>}
            {asig.apoyos && <p className="asis-apoyo">+ {asig.apoyos} (suma al total)</p>}
            {asig.es_apoyo && <p className="asis-apoyo">Apoyo: suma a la materia principal</p>}</div>
          {vista === 'asistencia' && detalle && !trayendo && <div className="reg-fecha"><strong>{fechaLarga(detalle.fecha)}</strong>
            {detalle.estado === 'cerrada' ? <span className="status-pill status-green"><Lock size={12}/>&nbsp;Confirmada</span> : detalle.estado === 'reabierta' ? <span className="status-pill status-amber">Reabierta</span> : <span className="status-pill status-blue">Sin confirmar</span>}</div>}
        </div>
        {deLaSeccion.length > 1 && <div className="reg-materias">{deLaSeccion.length <= 5
          ? deLaSeccion.map(a => <button key={a.id} aria-pressed={a.id === asigId} disabled={!!ocupado} onClick={() => elegirAsignacion(a)}>{a.materia}{todas ? ` · ${a.docente}` : ''}</button>)
          : <label>Materia <select value={asigId} disabled={!!ocupado} onChange={e => { const a = deLaSeccion.find(x => x.id === e.target.value); if (a) elegirAsignacion(a); }}>{deLaSeccion.map(a => <option key={a.id} value={a.id}>{a.materia} · {a.docente}</option>)}</select></label>}</div>}

        {vista === 'asistencia' && trayendo && <div className="empty-state"><span>Cargando la asistencia…</span></div>}
        {vista === 'asistencia' && !trayendo && !detalle && <div className="empty-state"><div className="empty-icon"><ClipboardCheck size={22}/></div><strong>{sesiones.length ? `Sin sesiones en el ${periodo(periodoVista)}` : 'Todavía no hay sesiones'}</strong>
          <span>{asig.mia ? 'Pasa la primera lista de esta sección.' : `La lista la pasa ${asig.docente}.`}</span>
          {asig.mia && <button className="btn primary" onClick={() => setVista('pasar')}><ClipboardCheck size={16}/> Pasar lista</button>}</div>}
        {vista === 'asistencia' && !trayendo && detalle && <>
          {detalle.motivo_reapertura && detalle.estado !== 'cerrada' && <div className="asis-nota reg-nota"><RotateCcw size={15}/> Reabierta. Motivo: {detalle.motivo_reapertura}</div>}
          {detalle.boletas_automaticas.length > 0 && <div className="asis-ato reg-nota"><ShieldAlert size={16}/><div>{detalle.boletas_automaticas.map((b, i) => <div key={i}><strong>{b.estudiante}</strong>: {b.accion === 'creada' ? 'se activó la boleta ATO' : 'se agregó el indicador 7 a su boleta'} (ausente {b.fechas.map(fechaLarga).join(', ')}).</div>)}</div></div>}
          <div className="table-wrap"><table className="reg-tabla"><thead><tr><th>Estudiante</th><th className="reg-ancha">Fecha</th><th className="reg-ancha">Período</th><th className="reg-ancha">Lecciones</th><th>Estado</th><th>Acciones</th></tr></thead><tbody>
            {detalle.estudiantes.map(e => { const l = marcas[e.id] ?? e.lecciones; const mixto = new Set(l).size > 1; const abierto = porLeccion.includes(e.id);
              const conAI = e.lecciones.includes('AI') && !cambiados.includes(e);
              const propia = conAI && detalle.puedo_justificar_propio, oficial = conAI && detalle.puedo_justificar, puedeReabrir = detalle.estado === 'cerrada' && detalle.puedo_reabrir;
              return <tr key={e.id} className={cambiados.includes(e) ? 'reg-cambiado' : undefined}>
                <td><strong>{e.nombre}</strong>{e.agregado && <span className="chip-admin">agregado</span>}</td>
                <td className="reg-ancha">{fechaLarga(detalle.fecha)}</td><td className="reg-ancha">{detalle.periodo}</td><td className="reg-ancha">{detalle.bloque_inicio ? nombreRango(detalle.bloque_inicio, detalle.cantidad_lecciones) : detalle.cantidad_lecciones}</td>
                <td><div className="reg-estado">
                  {mixto || abierto
                    ? l.map((x, i) => <button key={i} className={`asis-celda ${ESTADO_INFO[x].clase}`} disabled={!editable} title={`Lección ${(detalle.bloque_inicio ?? 1) + i}: ${ESTADO_INFO[x].nombre}`} aria-label={`${e.nombre}, lección ${(detalle.bloque_inicio ?? 1) + i}: ${ESTADO_INFO[x].nombre}`} onClick={() => marcar(e.id, i)}><small>L{(detalle.bloque_inicio ?? 1) + i}</small> {letra(x)}</button>)
                    : <Pastilla estado={l[0] ?? 'P'}/>}
                  {l.map((x, i) => x !== 'T' ? null : editable
                    ? <label key={`m${i}`} className="reg-min">{l.length > 1 ? `L${(detalle.bloque_inicio ?? 1) + i} ` : ''}<input type="number" min={1} max={120} placeholder="min" aria-label={`Minutos tarde de ${e.nombre}, lección ${(detalle.bloque_inicio ?? 1) + i}`} value={minutos[e.id]?.[i] ?? ''} onChange={ev => setMinutos(m => { const v = [...(m[e.id] ?? [])]; v[i] = ev.target.value ? Number(ev.target.value) : null; return { ...m, [e.id]: v }; })}/></label>
                    : minutos[e.id]?.[i] ? <span key={`m${i}`} className="field-hint">{minutos[e.id][i]} min</span> : null)}
                  {e.justif_propia && conAI && <span className="asis-jp" title={`En tu registro: ${e.justif_propia}`}>Justificada en mi registro</span>}</div></td>
                <td>{editable || propia || oficial || puedeReabrir ? <span className="reg-cambiar"><select aria-label={`Cambiar la asistencia de ${e.nombre}`} value="" disabled={!!ocupado} onChange={ev => cambiar(e, ev.target.value)}>
                  <option value="" hidden>Cambiar</option>
                  {editable && <optgroup label={detalle.cantidad_lecciones > 1 ? 'Toda la sesión' : 'Estado'}>{(['P', 'PN', 'T', 'AI', 'E'] as Estado[]).filter(x => x !== 'PN' || detalle.es_apoyo).map(x => <option key={x} value={x}>{CORTO[x]}</option>)}</optgroup>}
                  {editable && detalle.cantidad_lecciones > 1 && !mixto && <option value="lecciones">{abierto ? 'Marcar toda la sesión' : 'Marcar por lección'}</option>}
                  {(propia || oficial) && <optgroup label="Justificar">
                    {propia && (e.justif_propia ? <option value="quitar-propia">Quitar la de mi registro</option> : <option value="propia">En mi registro…</option>)}
                    {oficial && <option value="oficial">Justificación oficial…</option>}</optgroup>}
                  {puedeReabrir && <option value="reabrir">Reabrir la sesión…</option>}</select><ChevronDown size={15} aria-hidden="true"/></span> : <span className="field-hint">—</span>}</td></tr>; })}
          </tbody></table></div>
          <div className="reg-totales"><div className="reg-t-total"><Users size={20} aria-hidden="true"/> Total: <b>{detalle.estudiantes.length}</b></div>
            {(['P', 'PN', 'T', 'AI', 'J', 'E'] as Estado[]).filter(x => totales[x] > 0 || !['PN', 'E'].includes(x)).map(x => { const I = ICONO[x]; return <div key={x} className={ESTADO_INFO[x].clase}><I size={20} aria-hidden="true"/> {PLURAL[x]}: <b>{totales[x]}</b></div>; })}</div>
          {hayMixtos && <p className="field-hint reg-pie">Quien tiene marcas distintas por lección cuenta una sola vez, por la más importante.</p>}
          {(editable || (detalle.estado === 'cerrada' && detalle.puedo_editar)) && <div className="reg-acciones">
            {editable && <>
              {detalle.fuera_de_lista.length > 0 && <select className="reg-select" aria-label="Agregar estudiante a la lista" value="" disabled={!!ocupado} onChange={ev => { const id = ev.target.value; if (!id || !puedoSalir()) return;
                void trabajo('agregar', async () => { await rpc('agregar_a_sesion', { p_sesion: detalle.id, p_estudiante: id }); await refrescar(detalle.id); return 'Estudiante agregado a la lista.'; }); }}>
                <option value="">Agregar estudiante…</option>{detalle.fuera_de_lista.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select>}
              {detalle.estado === 'abierta' && <button className="btn secondary" disabled={!!ocupado} onClick={() => {
                if (!window.confirm('¿Eliminar esta sesión abierta por error? Queda anotada en el historial.')) return;
                void trabajo('borrar', async () => { await rpc('eliminar_sesion', { p_sesion: detalle.id, p_motivo: 'Abierta por error' }); mostrar(null); setListo(''); aplicarBase(await cargarBase(todas));
                  const { s, r } = await traerMateria(asig.id, periodoVista); const sig = s.find(x => !periodoVista || x.periodo === periodoVista); setSesiones(s); setResumen(r); mostrar(sig ? await traerDetalle(sig.id) : null); setListo(clave); return 'Sesión eliminada.'; });
              }}><Trash2 size={16}/> Eliminar sesión</button>}
              <span className="reg-hueco"/>
              <button className="btn secondary" disabled={!!ocupado || !cambiados.length} onClick={() => void trabajo('guardar', async () => { const n = await guardar(); await refrescar(detalle.id); return `Guardado (${n} cambio(s)). Falta confirmar.`; })}><Save size={16}/> Guardar{cambiados.length ? ` (${cambiados.length})` : ''}</button>
              <button className="btn primary" disabled={!!ocupado} onClick={() => {
                if (!window.confirm(`¿Confirmar la asistencia del ${fechaLarga(detalle.fecha)}? Después solo se puede cambiar reabriendo la sesión.`)) return;
                void trabajo('cerrar', async () => {
                  await guardar();
                  const r = await rpc<{ creadas: number; agregadas: number }>('cerrar_sesion', { p_sesion: detalle.id });
                  await refrescar(detalle.id);
                  const ato = r.creadas || r.agregadas ? ` Boletas ATO: ${r.creadas} activada(s), ${r.agregadas} con alerta agregada.` : '';
                  return `Asistencia confirmada.${ato}`;
                });
              }}><Lock size={16}/> {ocupado === 'cerrar' ? 'Confirmando…' : 'Confirmar asistencia'}</button></>}
            {detalle.estado === 'cerrada' && detalle.puedo_reabrir && <><span className="reg-hueco"/><button className="btn secondary" disabled={!!ocupado} onClick={reabrir}><RotateCcw size={16}/> Reabrir para corregir</button></>}
            {detalle.estado === 'cerrada' && !detalle.puedo_reabrir && <span className="field-hint">Pasaron más de 72 horas: para cambiarla, pídele al administrador que la reabra.</span>}
          </div>}
        </>}

        {vista === 'pasar' && asig.mia && <div className="reg-pasar">
          <p>Todos empiezan presentes{asig.grupo_dividido ? ' (solo tu grupo)' : ''}: después marcas tardías, ausencias y escapadas, y confirmas. Con 3 ausencias seguidas en la materia se activa la boleta ATO.</p>
          <div className="asis-form">
            <label>Fecha<input type="date" value={nueva.fecha} max={hoyCR()} onChange={e => setNueva(n => ({ ...n, fecha: e.target.value }))}/></label>
            {!hayHorario && <label>Cantidad de lecciones<input type="number" min={1} max={12} value={nueva.cantidad} onChange={e => setNueva(n => ({ ...n, cantidad: Number(e.target.value) || 1 }))}/></label>}
            {hayHorario && <><label>Lección n.º<select value={rango?.inicio ?? ''} disabled={!!ocupado || trayendo} onChange={e => setNueva(n => ({ ...n, inicio: Number(e.target.value) || null }))}>
              <option value="" disabled>Elige</option>
              {base.bloques.map(b => <option key={b.numero} value={b.numero} disabled={ocupadas.has(b.numero)}>{b.numero}{ocupadas.has(b.numero) ? ' (ya registrada)' : ''}</option>)}</select></label>
            <label>Cantidad de lecciones<select value={rango?.cantidad ?? 1} disabled={!!ocupado || trayendo || !rango} onChange={e => setNueva(n => ({ ...n, cantidad: Number(e.target.value) }))}>
              {Array.from({ length: Math.max(caben, 1) }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></label></>}
            <button className="btn primary" disabled={!!ocupado || trayendo || (hayHorario && !rango)} onClick={() => { if (!puedoSalir()) return; void trabajo('abrir', async () => {
              const id = await rpc<string>('abrir_sesion', { p_asignacion: asig.id, p_fecha: nueva.fecha, p_bloque: rango?.inicio ?? null, p_cantidad: rango?.cantidad ?? nueva.cantidad });
              limpiarNueva();
              if (periodoVista !== asig.periodo_actual) { preferida.current = id; setPeriodoVista(asig.periodo_actual); aplicarBase(await cargarBase(todas)); } else await refrescar(id);
              setVista('asistencia'); return 'Lista abierta: todos están presentes. Marca las excepciones y confirma.';
            }); }}><ClipboardCheck size={16}/> {ocupado === 'abrir' ? 'Abriendo…' : 'Pasar lista'}</button></div>
          {hayHorario && <p className="lec-horas" aria-live="polite">{rango && horario
            ? <><strong>{horario.desde} a {horario.hasta}</strong> · {rango.cantidad > 1 ? 'lecciones' : 'lección'} {nombreRango(rango.inicio, rango.cantidad)}{horario.pausas.length > 0 && ` · incluye ${horario.pausas.map(p => `${p.tipo} de ${p.minutos} min`).join(', ')}`}</>
            : 'Elige en qué lección empezaste; la hora sale sola.'}</p>}
          <p className="reg-colegio">La sesión queda en el <strong>{periodo(asig.periodo_actual)}</strong>, el período actual del colegio.
            {base.lleva && ([1, 2] as const).filter(p => p !== asig.periodo_actual).map(p => <button key={p} className="text-button" disabled={!!ocupado}
              onClick={() => { if (!puedoSalir() || !window.confirm(`¿Pasar TODO el colegio al ${periodo(p)}? Las sesiones nuevas de todos los docentes quedarán en ese período.`)) return;
                void trabajo('periodo', async () => { await rpc('cambiar_periodo', { p_periodo: p }); aplicarBase(await cargarBase(todas)); setPeriodoVista(p); return `El colegio pasó al ${periodo(p)}.`; }); }}>Pasar el colegio al {periodo(p)}</button>)}</p>
          {sinConfirmar.length > 0 && <div className="asis-nota reg-nota"><AlertTriangle size={15}/> Listas sin confirmar: {sinConfirmar.map(s => <button key={s.id} className="text-button" disabled={!!ocupado} onClick={() => {
            if (periodoVista && s.periodo !== periodoVista) { if (!puedoSalir()) return; preferida.current = s.id; setPeriodoVista(s.periodo); setVista('asistencia'); } else verSesion(s.id); }}>{fechaLarga(s.fecha)}</button>)}</div>}
        </div>}

        {vista === 'resumen' && <div className="reg-resumen">
          <div className="reg-resumen-cabeza"><p>Solo sesiones confirmadas. Las ausencias injustificadas (AI) y las escapadas (E) cuentan para el ausentismo: si llega a 11,11 %, la nota es 4; si no, 5. Con una racha de 3 se activa la boleta ATO.{asig.apoyos ? ' Incluye las lecciones de apoyo de la sección (FAE).' : ''}{verProja ? ' «P roja»: estuvo, pero no trabajó en FAE.' : ''}</p>
            <button className={`btn small-btn ${periodoVista === 0 ? 'primary' : 'secondary'}`} aria-pressed={periodoVista === 0} disabled={!!ocupado} onClick={() => elegirPeriodo(periodoVista === 0 ? asig.periodo_actual : 0)}>Todo el año</button></div>
          <div className="table-wrap"><table className="reg-tabla"><thead><tr><th>Estudiante</th><th>Lecciones</th><th title="Presente">P</th><th title="Tardía">T</th><th title="Ausencia injustificada">AI</th><th title="Justificada">J</th><th title="Escapada">E</th>{verProja && <th title="Presente, no trabajó (FAE)">P roja</th>}<th>Ausentismo</th><th title="Oficial, con las justificaciones de los auxiliares">Nota</th>{asig.mia && <><th title="Ausencias que justificaste en tu registro (no cambian la base oficial)">J propias</th><th title="Con tus justificaciones propias">Nota (mi registro)</th></>}<th>Racha</th></tr></thead><tbody>
            {!trayendo && resumen.map(r => <tr key={r.estudiante_id}><td><strong>{r.nombre}</strong></td><td>{r.lecciones}{r.lecciones_apoyo ? <span className="field-hint"> ({r.lecciones_apoyo} de apoyo)</span> : ''}</td><td>{r.presentes}</td><td>{r.tardias}</td><td>{r.ai}</td><td>{r.justificadas}</td><td>{r.escapadas}</td>
              {verProja && <td>{r.sin_trabajar ? <span className="asis-celda asis-pn">{r.sin_trabajar}</span> : 0}</td>}
              <td>{r.ausentismo === null ? '—' : `${Number(r.ausentismo).toFixed(2)} %`}</td>
              <td>{r.nota === 4 ? <span className="status-pill status-amber">4</span> : <span className="status-pill status-green">5</span>}</td>
              {asig.mia && <><td>{r.justificadas_propias}</td><td title={r.ausentismo_docente === null ? '' : `Ausentismo en tu registro: ${Number(r.ausentismo_docente).toFixed(2)} %`}>{r.nota_docente === 4 ? <span className="status-pill status-amber">4</span> : <span className="status-pill status-green">5</span>}</td></>}
              <td>{r.racha >= 2 ? <span className="status-pill status-red" title="Una ausencia más activa la boleta ATO">{r.racha}</span> : r.racha}</td></tr>)}
          </tbody></table>{trayendo ? <div className="empty-state"><span>Cargando el resumen…</span></div> : !resumen.length && <div className="empty-state"><strong>Sin sesiones confirmadas todavía</strong></div>}</div></div>}
      </section>}
    </div>}

    {agregar && <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h2>Mis materias</h2><button className="icon-button" onClick={() => setAgregar(null)}><X size={16}/></button></div>
      <div className="modal-body"><label>Sección<select className="filter-select" value={agregar.seccion} onChange={e => { const id = e.target.value;
        void trabajo('mat', async () => setAgregar({ seccion: id, materias: await rpc<MateriaSeccion[]>('materias_de_seccion', { p_seccion: id }) })); }}>
        {base.secciones.map(s => <option key={s.id} value={s.id}>{s.nombre}{s.nivel ? ` (${s.nivel})` : ''}</option>)}</select></label>
        <p className="field-hint">Marca las materias que das en esta sección. Primero van las del plan de estudios del nivel.</p>
        {!agregar.materias.length && <div className="empty-state"><strong>No hay catálogo de materias</strong><span>El administrador lo carga en Administración → Catálogo de materias.</span></div>}
        <div className="asis-checks">{agregar.materias.map(m => <label key={m.materia_id} className={`asis-check ${m.en_plan ? '' : 'fuera'}`}>
          <input type="checkbox" checked={m.mia} disabled={!!ocupado} onChange={e => void trabajo('asig', async () => {
            await rpc('asignar_materia', { p_seccion: agregar.seccion, p_materia: m.materia_id, p_asignar: e.target.checked });
            setAgregar({ seccion: agregar.seccion, materias: await rpc<MateriaSeccion[]>('materias_de_seccion', { p_seccion: agregar.seccion }) }); await refrescar();
          })}/>
          <span><strong>{m.nombre}</strong>{m.lecciones_semana ? ` · ${m.lecciones_semana}/sem` : ''}{m.grupo ? ` · grupo ${m.grupo}` : ''}{m.otros ? <em> · también: {m.otros}</em> : ''}</span></label>)}</div></div>
      <div className="modal-footer"><button className="btn primary" onClick={() => setAgregar(null)}><Check size={16}/> Listo</button></div></div></div>}

    {grupo && asig && <div className="modal-backdrop"><div className="modal"><div className="modal-head"><h2>Grupo dividido · {asig.seccion} {asig.materia}</h2><button className="icon-button" onClick={() => setGrupo(null)}><X size={16}/></button></div>
      <div className="modal-body"><p className="field-hint">Para talleres que se dividen (Artes Industriales / Vida Cotidiana, especialidades): marca solo tus estudiantes. Sin ninguno marcado, pasas lista a toda la sección.</p>
        <div className="asis-checks">{grupo.estudiantes.map((e, i) => <label key={e.id} className="asis-check"><input type="checkbox" checked={e.marcado}
          onChange={ev => setGrupo(g => g && ({ estudiantes: g.estudiantes.map((x, j) => j === i ? { ...x, marcado: ev.target.checked } : x) }))}/><span>{e.nombre}</span></label>)}</div></div>
      <div className="modal-footer"><button className="btn secondary" onClick={() => setGrupo(null)}>Cancelar</button>
        <button className="btn primary" disabled={!!ocupado} onClick={() => void trabajo('grupo', async () => {
          const n = await rpc<number>('definir_grupo', { p_asignacion: asig.id, p_estudiantes: grupo.estudiantes.filter(e => e.marcado).map(e => e.id) });
          setGrupo(null); await refrescar(); return n ? `Grupo guardado: ${n} estudiante(s). Las sesiones nuevas usan solo ese grupo.` : 'Sin grupo: pasas lista a toda la sección.';
        })}><UserPlus size={16}/> Guardar grupo</button></div></div></div>}
  </AppShell>;
}
