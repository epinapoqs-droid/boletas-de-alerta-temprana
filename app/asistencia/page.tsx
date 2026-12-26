'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/app/components/app-shell';
import Link from 'next/link';
import { AlertTriangle, Bell, BookOpen, Check, ClipboardCheck, History, Lock, Plus, RotateCcw, Save, ShieldAlert, Trash2, UserPlus, Users, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ESTADO_INFO, bloqueActual, fechaLarga, hhmm, hoyCR, leccionesSugeridas, letra, nombrePeriodo, resumenLecciones, siguiente,
  type Asignacion, type Aviso, type Bloque, type DetalleSesion, type Estado, type MateriaSeccion, type ResumenFila, type SesionFila,
} from '@/lib/asistencia';

type SeccionMia = { id: string; nombre: string; nivel: string; mia: boolean };
type Vista = 'lista' | 'sesiones' | 'resumen';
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

// Registro de asistencia por docente: sus materias, pasar lista por sesión y resumen REAC.
// Al confirmar una sesión, la base revisa las 3 ausencias seguidas y activa la boleta ATO sola.
export default function AsistenciaPage() {
  const [base, setBase] = useState<Base>({ asignaciones: [], avisos: [], bloques: [], secciones: [], lleva: false });
  const [todas, setTodas] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState('');
  const [asigId, setAsigId] = useState('');
  const [vista, setVista] = useState<Vista>('lista');
  const [sesiones, setSesiones] = useState<SesionFila[]>([]);
  const [resumen, setResumen] = useState<ResumenFila[]>([]);
  const [detalle, setDetalle] = useState<DetalleSesion | null>(null);
  const [marcas, setMarcas] = useState<Record<string, Estado[]>>({});
  const [minutos, setMinutos] = useState<Record<string, (number | null)[]>>({});
  const [nueva, setNueva] = useState({ fecha: hoyCR(), bloque: '' as string, cantidad: 2 });
  const [agregar, setAgregar] = useState<{ seccion: string; materias: MateriaSeccion[] } | null>(null);
  const [grupo, setGrupo] = useState<{ estudiantes: { id: string; nombre: string; marcado: boolean }[] } | null>(null);
  // Período que se mira en el resumen: el actual de la materia, o 0 = todo el año.
  const [periodoVista, setPeriodoVista] = useState<number | null>(null);

  const asig = base.asignaciones.find(a => a.id === asigId) ?? null;
  // Columna «P roja»: si hay FAE de otro docente, o si quedó alguna marcada de cuando lo había.
  const verProja = !!asig && (!!asig.apoyos || asig.es_apoyo || resumen.some(r => r.sin_trabajar > 0));
  const noLeidos = base.avisos.filter(a => !a.leido);

  function aplicarBase(b: Base) {
    setBase(b); setCargando(false);
    setAsigId(prev => prev && b.asignaciones.some(a => a.id === prev) ? prev : (b.asignaciones[0]?.id ?? ''));
    setPeriodoVista(prev => prev ?? b.asignaciones[0]?.periodo_actual ?? null);
  }
  useEffect(() => {
    let vivo = true;
    cargarBase().then(b => { if (vivo) aplicarBase(b); }).catch(e => { if (vivo) { setError(mensaje(e)); setCargando(false); } });
    return () => { vivo = false; };
  }, []);

  // Al cambiar de materia: sus sesiones y su resumen.
  useEffect(() => {
    if (!asigId) return;
    let vivo = true;
    Promise.all([rpc<SesionFila[]>('sesiones_de', { p_asignacion: asigId }), rpc<ResumenFila[]>('resumen_asistencia', { p_asignacion: asigId, p_periodo: periodoVista || null })])
      .then(([s, r]) => { if (vivo) { setSesiones(s); setResumen(r); } })
      .catch(e => { if (vivo) setError(mensaje(e)); });
    return () => { vivo = false; };
  }, [asigId, periodoVista]);

  function elegirAsignacion(a: Asignacion) {
    setAsigId(a.id); setDetalle(null); setVista('lista'); setPeriodoVista(a.periodo_actual);
    setNueva({ fecha: hoyCR(), bloque: String(bloqueActual(base.bloques) ?? ''), cantidad: leccionesSugeridas(a.lecciones_semana, a.unificada) });
  }

  async function trabajo(etiqueta: string, f: () => Promise<string | void>) {
    setOcupado(etiqueta); setError(''); setAviso('');
    try { const m = await f(); if (m) setAviso(m); }
    catch (e) { setError(mensaje(e)); }
    finally { setOcupado(''); }
  }
  async function refrescar(idSesion?: string) {
    const b = await cargarBase(todas); aplicarBase(b);
    if (asigId) {
      setSesiones(await rpc<SesionFila[]>('sesiones_de', { p_asignacion: asigId }));
      setResumen(await rpc<ResumenFila[]>('resumen_asistencia', { p_asignacion: asigId, p_periodo: periodoVista || null }));
    }
    if (idSesion) await abrirDetalle(idSesion);
  }
  async function abrirDetalle(idSesion: string) {
    const d = await rpc<DetalleSesion>('detalle_sesion', { p_sesion: idSesion });
    setDetalle(d);
    setMarcas(Object.fromEntries(d.estudiantes.map(e => [e.id, [...e.lecciones]])));
    setMinutos(Object.fromEntries(d.estudiantes.map(e => [e.id, [...e.minutos]])));
    setVista('lista');
  }

  const editable = !!detalle && detalle.puedo_editar && detalle.estado !== 'cerrada';
  const cambiados = useMemo(() => !detalle ? [] : detalle.estudiantes.filter(e =>
    (marcas[e.id] ?? []).join() !== e.lecciones.join() || (minutos[e.id] ?? []).join() !== e.minutos.join()), [detalle, marcas, minutos]);
  const conteo = useMemo(() => {
    const c = { P: 0, PN: 0, T: 0, AI: 0, J: 0, E: 0 } as Record<Estado, number>;
    for (const l of Object.values(marcas)) for (const e of l) c[e]++;
    return c;
  }, [marcas]);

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

  const sinMaterias = !cargando && !base.asignaciones.length;
  const abrirMisMaterias = () => void trabajo('secc', async () => {
    if (!base.secciones.length) throw new Error('Primero marca tus secciones en la pestaña «Secciones» de la página principal.');
    const s = base.secciones[0]; setAgregar({ seccion: s.id, materias: await rpc<MateriaSeccion[]>('materias_de_seccion', { p_seccion: s.id }) });
  });

  return <AppShell active="asistencia">
    <div className="page-heading"><div><div className="eyebrow">ASISTENCIA</div><h1>Registro de asistencia</h1><p>Todos empiezan presentes: marca solo tardías, ausencias y escapadas. Al confirmar, si un estudiante suma 3 ausencias seguidas en la materia, se activa su boleta ATO.</p></div>
      {base.lleva && <div className="heading-actions"><button className="btn secondary" disabled={!!ocupado} onClick={abrirMisMaterias}><Plus size={16}/> Mis materias</button></div>}</div>

    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}

    {noLeidos.length > 0 && <div className="asis-avisos"><div className="asis-avisos-head"><Bell size={17}/><strong>{noLeidos.length} aviso(s) de boletas ATO por ausencias</strong>
      <button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void trabajo('leer', async () => { await rpc('marcar_avisos_leidos', { p_ids: null }); await refrescar(); })}><Check size={14}/> Marcar como leídos</button>
      <Link className="btn secondary small-btn" href="/?v=boletas"><ShieldAlert size={14}/> Ver boletas</Link></div>
      <ul>{noLeidos.slice(0, 8).map(a => <li key={a.id}><span className={`status-pill ${a.tipo === 'ato_creada' ? 'status-red' : 'status-amber'}`}>{a.tipo === 'ato_creada' ? 'Boleta activada' : 'Alerta agregada'}</span> {a.texto}</li>)}</ul></div>}

    {sinMaterias && <div className="panel"><div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><strong>Todavía no tienes materias</strong>
      <span>{todas ? 'Soporte todavía no ha asignado materias a ningún docente.' : base.lleva ? 'Asigna las materias de cada docente en el Panel de soporte. Si tú también das clases, puedes tomar las tuyas aquí.' : 'Tus materias las asigna soporte (administración, auxiliares o personal administrativo). Si falta alguna, pídesela a ellos.'}</span>
      <div className="row-actions">{base.lleva && <button className="btn primary" disabled={!!ocupado} onClick={abrirMisMaterias}><Plus size={16}/> Elegir mis materias</button>}
        {base.lleva && <button className="btn secondary" disabled={!!ocupado} onClick={() => void trabajo('ver', async () => { const t = !todas; setTodas(t); setDetalle(null); aplicarBase(await cargarBase(t)); })}>{todas ? 'Ver solo las mías' : 'Ver todo el colegio'}</button>}</div></div></div>}

    {!sinMaterias && <div className="asis-layout">
      <aside className="panel asis-materias"><div className="panel-head"><div><h2>{todas ? 'Todo el colegio' : 'Mis materias'}</h2><p>{cargando ? 'Cargando…' : `${base.asignaciones.length} materia(s)`}</p></div></div>
        {base.lleva && <div className="asis-ver"><button className={`btn small-btn ${!todas ? 'primary' : 'secondary'}`} disabled={!!ocupado} onClick={() => void trabajo('ver', async () => { setTodas(false); setDetalle(null); aplicarBase(await cargarBase(false)); })}>Mías</button>
          <button className={`btn small-btn ${todas ? 'primary' : 'secondary'}`} disabled={!!ocupado} onClick={() => void trabajo('ver', async () => { setTodas(true); setDetalle(null); aplicarBase(await cargarBase(true)); })}>Todo el colegio</button></div>}
        {base.asignaciones.map(a => <button key={a.id} className={`asis-materia ${a.id === asigId ? 'active' : ''}`} onClick={() => elegirAsignacion(a)}>
          <strong>{a.seccion} · {a.materia}</strong>
          <span>{a.grupo_dividido ? `grupo de ${a.en_grupo}` : `${a.estudiantes} estudiantes`}{a.lecciones_semana ? ` · ${a.lecciones_semana} lecc./semana` : ''}</span>
          {!a.mia && <span>Docente: {a.docente}</span>}
          {a.apoyos && <span className="asis-apoyo">+ {a.apoyos} (suma al total)</span>}
          {a.es_apoyo && <span className="asis-apoyo">Apoyo: suma a la materia principal</span>}
          <span>{a.sesiones} sesión(es){a.abiertas ? <b className="asis-pend"> · {a.abiertas} sin confirmar</b> : ''}</span></button>)}
      </aside>

      {asig && <section className="asis-main">
        <div className="panel"><div className="toolbar asis-tabs">
          <button className={`btn small-btn ${vista === 'lista' ? 'primary' : 'secondary'}`} onClick={() => setVista('lista')}><ClipboardCheck size={15}/> Pasar lista</button>
          <button className={`btn small-btn ${vista === 'sesiones' ? 'primary' : 'secondary'}`} onClick={() => setVista('sesiones')}><History size={15}/> Sesiones ({sesiones.length})</button>
          <button className={`btn small-btn ${vista === 'resumen' ? 'primary' : 'secondary'}`} onClick={() => setVista('resumen')}><Users size={15}/> Resumen REAC</button>
          {asig.mia && <button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void trabajo('grupo', async () => {
            const { data, error: e } = await createClient().from('matriculas').select('estudiante_id, estudiantes(nombre_completo, apellido1)').eq('seccion_id', asig.seccion_id).eq('vigente', true);
            if (e) throw new Error(e.message);
            const { data: g } = await createClient().from('asignacion_estudiantes').select('estudiante_id').eq('asignacion_id', asig.id);
            const en = new Set((g ?? []).map(x => x.estudiante_id as string));
            const filas = (data ?? []).map(x => { const est = x.estudiantes as unknown as { nombre_completo: string; apellido1: string } | null; return { id: x.estudiante_id as string, nombre: est?.nombre_completo ?? '', ap: est?.apellido1 ?? '', marcado: en.has(x.estudiante_id as string) }; });
            filas.sort((a, b) => a.ap.localeCompare(b.ap, 'es'));
            setGrupo({ estudiantes: filas });
          })}><Users size={15}/> Grupo dividido</button>}
          <span className="asis-periodo" title="Como en el Registro: las sesiones nuevas quedan en el período del colegio">Período del colegio: <strong>{nombrePeriodo(asig.periodo_actual)}</strong>
            {base.lleva && ([1, 2] as const).filter(p => p !== asig.periodo_actual).map(p => <button key={p} className="btn secondary small-btn" disabled={!!ocupado}
              onClick={() => { if (!window.confirm(`¿Pasar TODO el colegio al ${nombrePeriodo(p)}? Las sesiones nuevas de todos los docentes quedarán en ese período.`)) return;
                void trabajo('periodo', async () => { await rpc('cambiar_periodo', { p_periodo: p }); setPeriodoVista(p); await refrescar(); return `El colegio pasó al ${nombrePeriodo(p)}.`; }); }}>Pasar al {nombrePeriodo(p)}</button>)}</span>
          <span className="result-count">{asig.seccion} · {asig.materia}</span></div></div>

        {vista === 'lista' && !detalle && !asig.mia && <div className="panel"><div className="empty-state"><strong>Materia de {asig.docente}</strong><span>Como auxiliar puedes ver sus sesiones y el resumen, y justificar ausencias; pasar lista lo hace el docente.</span></div></div>}
        {vista === 'lista' && !detalle && asig.mia && <div className="panel asis-abrir"><div className="panel-head"><div><h2>Abrir sesión</h2><p>Se congela la lista de estudiantes de la sección{asig.grupo_dividido ? ' (solo tu grupo)' : ''}; todos quedan presentes. Queda en el <strong>{nombrePeriodo(asig.periodo_actual)}</strong>.</p></div></div>
          <div className="asis-form">
            <label>Fecha<input type="date" value={nueva.fecha} max={hoyCR()} onChange={e => setNueva(n => ({ ...n, fecha: e.target.value }))}/></label>
            <label>Bloque<select value={nueva.bloque} onChange={e => setNueva(n => ({ ...n, bloque: e.target.value }))}><option value="">Sin bloque</option>
              {base.bloques.map(b => <option key={b.numero} value={b.numero}>{b.numero} · {hhmm(b.hora_inicio)}–{hhmm(b.hora_fin)}</option>)}</select></label>
            <label>Lecciones<input type="number" min={1} max={12} value={nueva.cantidad} onChange={e => setNueva(n => ({ ...n, cantidad: Number(e.target.value) || 1 }))}/></label>
            <button className="btn primary" disabled={!!ocupado} onClick={() => void trabajo('abrir', async () => {
              const id = await rpc<string>('abrir_sesion', { p_asignacion: asig.id, p_fecha: nueva.fecha, p_bloque: nueva.bloque ? Number(nueva.bloque) : null, p_cantidad: nueva.cantidad });
              await refrescar(id); return 'Sesión abierta: todos están presentes. Marca las excepciones y confirma.';
            })}><ClipboardCheck size={16}/> {ocupado === 'abrir' ? 'Abriendo…' : 'Abrir sesión'}</button></div>
          {sesiones.some(s => s.estado !== 'cerrada') && <div className="asis-nota"><AlertTriangle size={15}/> Tienes sesiones sin confirmar: {sesiones.filter(s => s.estado !== 'cerrada').map(s => <button key={s.id} className="text-button" onClick={() => void trabajo('det', () => abrirDetalle(s.id))}>{fechaLarga(s.fecha)}</button>)}</div>}</div>}

        {vista === 'lista' && detalle && <div className="panel">
          <div className="panel-head"><div><h2>{fechaLarga(detalle.fecha)} · {nombrePeriodo(detalle.periodo)} · {detalle.cantidad_lecciones} lección(es){detalle.bloque_inicio ? ` · desde el bloque ${detalle.bloque_inicio}` : ''}</h2>
            <p>{detalle.seccion} · {detalle.materia}{detalle.es_apoyo && detalle.materia_principal ? ` (apoyo de ${detalle.materia_principal})` : ''} · {detalle.docente} · {detalle.estado === 'cerrada' ? <span className="status-pill status-green"><Lock size={12}/> Confirmada</span> : detalle.estado === 'reabierta' ? <span className="status-pill status-amber">Reabierta</span> : <span className="status-pill status-blue">Sin confirmar</span>}
              {detalle.motivo_reapertura && detalle.estado !== 'cerrada' ? ` · motivo: ${detalle.motivo_reapertura}` : ''}</p></div>
            <button className="btn secondary small-btn" onClick={() => setDetalle(null)}><X size={15}/> Cerrar vista</button></div>
          <div className="asis-leyenda">{(Object.keys(ESTADO_INFO) as Estado[]).filter(e => e !== 'PN' || detalle.es_apoyo).map(e => <span key={e} className={`asis-chip ${ESTADO_INFO[e].clase}`}>{letra(e)} · {ESTADO_INFO[e].nombre}: <b>{conteo[e]}</b></span>)}
            {editable && <span className="field-hint">Toca una lección para cambiarla: {detalle.es_apoyo ? 'P → P roja (no trabajó) → T → AI → E → P. La P roja cuenta como presente y la ve el docente de ' + (detalle.materia_principal ?? 'la materia principal') + '.' : 'P → T → AI → E → P.'}</span>}</div>
          {detalle.boletas_automaticas.length > 0 && <div className="asis-ato"><ShieldAlert size={16}/><div>{detalle.boletas_automaticas.map((b, i) => <div key={i}><strong>{b.estudiante}</strong>: {b.accion === 'creada' ? 'se activó la boleta ATO' : 'se agregó el indicador 7 a su boleta'} (ausente {b.fechas.map(fechaLarga).join(', ')}).</div>)}</div></div>}
          <div className="table-wrap"><table className="asis-tabla"><thead><tr><th>ESTUDIANTE</th>{Array.from({ length: detalle.cantidad_lecciones }, (_, i) => <th key={i}>L{i + 1}</th>)}<th>RESUMEN</th><th/></tr></thead><tbody>
            {detalle.estudiantes.map(e => { const l = marcas[e.id] ?? e.lecciones; return <tr key={e.id}>
              <td><strong>{e.nombre}</strong>{e.agregado && <span className="chip-admin">agregado</span>}</td>
              {l.map((x, i) => <td key={i}><button className={`asis-celda ${ESTADO_INFO[x].clase}`} disabled={!editable} title={ESTADO_INFO[x].nombre} onClick={() => marcar(e.id, i)}>{letra(x)}</button>
                {x === 'T' && editable && <input className="asis-min" type="number" min={1} max={120} placeholder="min" value={minutos[e.id]?.[i] ?? ''} onChange={ev => setMinutos(m => { const v = [...(m[e.id] ?? [])]; v[i] = ev.target.value ? Number(ev.target.value) : null; return { ...m, [e.id]: v }; })}/>}</td>)}
              <td>{resumenLecciones(l)}</td>
              <td className="row-actions">{editable && <><button className="text-button" onClick={() => todo(e.id, 'AI')}>Ausente</button><button className="text-button" onClick={() => todo(e.id, 'P')}>Presente</button></>}
                {detalle.puedo_justificar_propio && e.lecciones.includes('AI') && !cambiados.includes(e) && (e.justif_propia
                  ? <span className="asis-jp" title={`En tu registro: ${e.justif_propia}`}>J en mi registro <button className="text-button" disabled={!!ocupado} onClick={() => void trabajo('jp', async () => { await rpc('justificar_en_mi_registro', { p_sesion: detalle.id, p_estudiante: e.id, p_motivo: null, p_quitar: true }); await refrescar(detalle.id); return 'Justificación quitada de tu registro.'; })}>Quitar</button></span>
                  : <button className="text-button" disabled={!!ocupado} title="Solo para tu resumen y tu nota; no cambia la asistencia oficial ni el ATO" onClick={() => {
                      const motivo = window.prompt(`Justificar a ${e.nombre} en TU registro (no cambia la asistencia oficial; esa la hacen los auxiliares). Motivo:`); if (!motivo) return;
                      void trabajo('jp', async () => { const n = await rpc<number>('justificar_en_mi_registro', { p_sesion: detalle.id, p_estudiante: e.id, p_motivo: motivo }); await refrescar(detalle.id); return `${n} lección(es) justificada(s) en tu registro.`; });
                    }}>Justificar en mi registro</button>)}
                {detalle.puedo_justificar && e.lecciones.includes('AI') && !cambiados.includes(e) && <button className="text-button" disabled={!!ocupado} onClick={() => {
                  const motivo = window.prompt(`Justificación OFICIAL de ${e.nombre} (cambia AI por J en la base y queda en el historial). Motivo:`); if (!motivo) return;
                  void trabajo('just', async () => { const n = await rpc<number>('justificar_ausencia', { p_sesion: detalle.id, p_estudiante: e.id, p_motivo: motivo }); await refrescar(detalle.id); return `${n} lección(es) con justificación oficial.`; });
                }}>Justificación oficial</button>}</td></tr>; })}
          </tbody></table></div>
          <div className="panel-footer asis-acciones">
            {editable && <>
              <button className="btn secondary" disabled={!!ocupado || !cambiados.length} onClick={() => void trabajo('guardar', async () => { const n = await guardar(); await refrescar(detalle.id); return `Guardado (${n} cambio(s)). Falta confirmar.`; })}><Save size={16}/> Guardar ({cambiados.length})</button>
              <button className="btn primary" disabled={!!ocupado} onClick={() => {
                if (!window.confirm(`¿Confirmar la asistencia del ${fechaLarga(detalle.fecha)}? Después solo se puede cambiar reabriendo la sesión.`)) return;
                void trabajo('cerrar', async () => {
                  await guardar();
                  const r = await rpc<{ creadas: number; agregadas: number }>('cerrar_sesion', { p_sesion: detalle.id });
                  await refrescar(detalle.id);
                  const ato = r.creadas || r.agregadas ? ` Boletas ATO: ${r.creadas} activada(s), ${r.agregadas} con alerta agregada.` : '';
                  return `Asistencia confirmada.${ato}`;
                });
              }}><Lock size={16}/> {ocupado === 'cerrar' ? 'Confirmando…' : 'Confirmar asistencia'}</button>
              {detalle.fuera_de_lista.length > 0 && <select className="filter-select" value="" onChange={ev => { const id = ev.target.value; if (!id) return;
                void trabajo('agregar', async () => { await rpc('agregar_a_sesion', { p_sesion: detalle.id, p_estudiante: id }); await refrescar(detalle.id); return 'Estudiante agregado a la lista.'; }); }}>
                <option value="">Agregar estudiante que llegó…</option>{detalle.fuera_de_lista.map(f => <option key={f.id} value={f.id}>{f.nombre}</option>)}</select>}
              {detalle.estado === 'abierta' && <button className="btn secondary" disabled={!!ocupado} onClick={() => {
                if (!window.confirm('¿Eliminar esta sesión abierta por error? Queda anotada en el historial.')) return;
                void trabajo('borrar', async () => { await rpc('eliminar_sesion', { p_sesion: detalle.id, p_motivo: 'Abierta por error' }); setDetalle(null); await refrescar(); return 'Sesión eliminada.'; });
              }}><Trash2 size={16}/> Eliminar</button>}
            </>}
            {detalle.estado === 'cerrada' && detalle.puedo_reabrir && <button className="btn secondary" disabled={!!ocupado} onClick={() => {
              const motivo = window.prompt('¿Por qué se reabre la sesión? (queda en el historial)'); if (!motivo) return;
              void trabajo('reabrir', async () => { await rpc('reabrir_sesion', { p_sesion: detalle.id, p_motivo: motivo }); await refrescar(detalle.id); return 'Sesión reabierta.'; });
            }}><RotateCcw size={16}/> Reabrir</button>}
            {detalle.estado === 'cerrada' && !detalle.puedo_reabrir && detalle.puedo_editar && <span className="field-hint">Pasaron más de 72 horas: para cambiarla, pídele al administrador que la reabra.</span>}
          </div></div>}

        {vista === 'sesiones' && <div className="panel"><div className="table-wrap"><table><thead><tr><th>FECHA</th><th>PERÍODO</th><th>BLOQUE</th><th>LECCIONES</th><th>ESTADO</th><th>AUSENTES</th><th>TARDÍAS</th><th/></tr></thead><tbody>
          {sesiones.map(s => <tr key={s.id}><td><strong>{fechaLarga(s.fecha)}</strong></td><td>{s.periodo === 2 ? 'II' : 'I'}</td><td>{s.bloque_inicio ?? '—'}</td><td>{s.cantidad_lecciones}</td>
            <td>{s.estado === 'cerrada' ? <span className="status-pill status-green">Confirmada</span> : s.estado === 'reabierta' ? <span className="status-pill status-amber">Reabierta</span> : <span className="status-pill status-blue">Sin confirmar</span>}</td>
            <td>{s.ausentes}</td><td>{s.tardias}</td><td><button className="btn secondary small-btn" onClick={() => void trabajo('det', () => abrirDetalle(s.id))}>Abrir</button></td></tr>)}
        </tbody></table>{!sesiones.length && <div className="empty-state"><strong>Todavía no hay sesiones</strong><span>Abre la primera en «Pasar lista».</span></div>}</div></div>}

        {vista === 'resumen' && <div className="panel"><div className="panel-head"><div><h2>Resumen REAC (sesiones confirmadas)</h2><p>Solo AI y E cuentan para el ausentismo. Nota de asistencia: 4 si el ausentismo llega a 11,11 %; si no, 5 (igual que el Registro Académico). «Nota» es la oficial (con las justificaciones de los auxiliares); «Nota (mi registro)» suma además tus justificaciones propias. «Racha» = sesiones seguidas ausente: con 3 se activa la boleta ATO.{asig.apoyos ? ' Incluye las lecciones de apoyo de la sección (FAE), las dé quien las dé; «P roja» = estuvo pero no trabajó en FAE (para tu nota).' : ''}</p></div></div>
          <div className="toolbar">{[1, 2, 0].map(p => <button key={p} className={`btn small-btn ${(periodoVista ?? 0) === p ? 'primary' : 'secondary'}`} onClick={() => setPeriodoVista(p)}>{nombrePeriodo(p || null)}</button>)}
            <span className="result-count">Total del período: lecciones, ausencias{verProja ? ' y P rojas de FAE' : ''}.</span></div>
          <div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>LECCIONES</th><th>P</th><th>T</th><th>AI</th><th>J</th><th>E</th>{verProja && <th title="Presente, no trabajó (FAE)">P ROJA</th>}<th>AUSENTISMO</th><th>NOTA</th>{asig.mia && <><th title="Ausencias que justificaste en tu registro (no cambian la base oficial)">J PROPIAS</th><th title="Con tus justificaciones propias">NOTA (MI REGISTRO)</th></>}<th>RACHA</th></tr></thead><tbody>
            {resumen.map(r => <tr key={r.estudiante_id}><td><strong>{r.nombre}</strong></td><td>{r.lecciones}{r.lecciones_apoyo ? <span className="field-hint"> ({r.lecciones_apoyo} de apoyo)</span> : ''}</td><td>{r.presentes}</td><td>{r.tardias}</td><td>{r.ai}</td><td>{r.justificadas}</td><td>{r.escapadas}</td>
              {verProja && <td>{r.sin_trabajar ? <span className="asis-celda asis-pn">{r.sin_trabajar}</span> : 0}</td>}
              <td>{r.ausentismo === null ? '—' : `${Number(r.ausentismo).toFixed(2)} %`}</td>
              <td>{r.nota === 4 ? <span className="status-pill status-amber">4</span> : <span className="status-pill status-green">5</span>}</td>
              {asig.mia && <><td>{r.justificadas_propias}</td><td title={r.ausentismo_docente === null ? '' : `Ausentismo en tu registro: ${Number(r.ausentismo_docente).toFixed(2)} %`}>{r.nota_docente === 4 ? <span className="status-pill status-amber">4</span> : <span className="status-pill status-green">5</span>}</td></>}
              <td>{r.racha >= 2 ? <span className="status-pill status-red" title="Una ausencia más activa la boleta ATO">{r.racha}</span> : r.racha}</td></tr>)}
          </tbody></table>{!resumen.length && <div className="empty-state"><strong>Sin sesiones confirmadas todavía</strong></div>}</div></div>}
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
