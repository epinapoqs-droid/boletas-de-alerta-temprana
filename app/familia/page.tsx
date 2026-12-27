// @skill: buzon-y-mensajes-con-plantilla
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, CalendarCheck, Check, Gavel, KeyRound, LogOut, Mail, Send, Users, X } from 'lucide-react';
import { COLOR_CATEGORIA, type Categoria } from '@/lib/faltas-reac';
import { createClient } from '@/lib/supabase/client';

type Yo = { nombre: string; colegio: string; periodo_actual: number; respuestas_por_mensaje: number; estudiantes: { id: string; nombre: string; seccion: string }[] };
type Materia = { materia: string; lecciones: number; presentes: number; tardias: number; ausencias_injustificadas: number; justificadas: number; escapadas: number; ausentismo: string | null };
type Fecha = { fecha: string; materia: string; lecciones: number; tardias: number; ausencias_injustificadas: number; justificadas: number; escapadas: number };
type Incidencia = { fecha: string; categoria: Categoria; falta: string; articulo: number; rebajo_conducta: number; accion_correctiva: string; detalle: string };
type Hilo = { id: string; asunto: string; estudiante: string; con: string; ultimo_mensaje_en: string; no_leidos: number; puede_responder: boolean };
type Detalle = { id: string; asunto: string; estudiante: string; docente: string | null; mensajes: { id: string; autor_tipo: 'docente' | 'encargado'; cuerpo: string; creado_en: string }[] };

const hora = (t: string) => new Date(t).toLocaleString('es-CR', { timeZone: 'America/Costa_Rica', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const dia = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CR', { weekday: 'short', day: 'numeric', month: 'short' });

// Portal del encargado de familia: solo lectura de la asistencia oficial y buzón con sus docentes.
export default function FamiliaPage() {
  const [yo, setYo] = useState<Yo | null>(null); const [sinAcceso, setSinAcceso] = useState('');
  const [tab, setTab] = useState<'asistencia' | 'conducta' | 'mensajes'>('asistencia');
  const [incs, setIncs] = useState<Incidencia[] | null>(null);
  const [est, setEst] = useState(''); const [periodo, setPeriodo] = useState<number | null>(null);
  const [materias, setMaterias] = useState<Materia[] | null>(null); const [fechas, setFechas] = useState<Fecha[]>([]);
  const [hilos, setHilos] = useState<Hilo[] | null>(null); const [abierto, setAbierto] = useState<Detalle | null>(null);
  const [respuesta, setRespuesta] = useState(''); const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const { data, error: e } = await createClient().rpc('familia_yo');
      if (!vivo) return;
      if (e) { setSinAcceso(e.message || 'No tienes acceso al portal de familias.'); return; }
      const y = data as Yo; setYo(y); setEst(y.estudiantes[0]?.id ?? ''); setPeriodo(y.periodo_actual);
    })();
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (!est) return; let vivo = true;
    void (async () => {
      const sb = createClient(); const p = periodo === 0 ? null : periodo;
      const [a, f, inc] = await Promise.all([sb.rpc('familia_asistencia', { p_estudiante: est, p_periodo: p }), sb.rpc('familia_ausencias', { p_estudiante: est, p_periodo: p }), sb.rpc('familia_incidencias', { p_estudiante: est })]);
      if (!vivo) return;
      setIncs(inc.error ? [] : (inc.data as Incidencia[]) ?? []);
      if (a.error) { setError(a.error.message); setMaterias([]); return; }
      setMaterias(a.data as Materia[]); setFechas((f.data as Fecha[]) ?? []);
    })();
    return () => { vivo = false; };
  }, [est, periodo]);
  useEffect(() => {
    if (!yo) return; let vivo = true;
    void (async () => { const { data } = await createClient().rpc('buzon_mis_hilos'); if (vivo) setHilos((data as Hilo[]) ?? []); })();
    return () => { vivo = false; };
  }, [yo, abierto]);
  useEffect(() => { if (!aviso && !error) return; const t = setTimeout(() => { setAviso(''); setError(''); }, 5000); return () => clearTimeout(t); }, [aviso, error]);

  async function abrir(id: string) {
    setRespuesta('');
    const { data, error: e } = await createClient().rpc('buzon_hilo', { p_hilo: id });
    if (e) { setError(e.message); return; } setAbierto(data as Detalle);
  }
  async function responder() {
    if (!abierto || !respuesta.trim()) return;
    setOcupado(true);
    const { error: e } = await createClient().rpc('buzon_responder', { p_hilo: abierto.id, p_cuerpo: respuesta.trim() });
    setOcupado(false);
    if (e) { setError(e.message); return; }
    setAviso('Respuesta enviada.'); await abrir(abierto.id);
  }

  const salir = <form action="/auth/signout" method="post"><button className="btn secondary small-btn" type="submit"><LogOut size={15}/> Salir</button></form>;
  if (sinAcceso) return <main className="login-shell"><div className="panel login-card no-docente"><div className="empty-icon"><AlertTriangle size={22}/></div><h1>Sin acceso</h1><p>{sinAcceso}</p>{salir}</div></main>;
  if (!yo) return <main className="login-shell"><div className="panel login-card"><p>Cargando…</p></div></main>;
  const noLeidos = (hilos ?? []).reduce((n, h) => n + h.no_leidos, 0);
  const hiloActual = hilos?.find(h => h.id === abierto?.id);

  return <main className="admin-shell familia"><div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow">{yo.colegio.toUpperCase()} · FAMILIA</div><h1>Hola, {yo.nombre.split(' ')[0]}</h1><p>Asistencia confirmada por los docentes, conducta y mensajes del colegio. Si ves algo que no coincide, comunícate con el docente o con la oficina.</p></div>
      <div className="heading-actions"><Link className="btn secondary small-btn" href="/cuenta"><KeyRound size={15}/> Mi contraseña</Link>{salir}</div></div>
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}

    <div className="fam-tabs"><button className={tab === 'asistencia' ? 'active' : ''} onClick={() => setTab('asistencia')}><CalendarCheck size={16}/> Asistencia</button>
      <button className={tab === 'conducta' ? 'active' : ''} onClick={() => setTab('conducta')}><Gavel size={16}/> Conducta{(incs?.length ?? 0) > 0 && <b>{incs?.length}</b>}</button>
      <button className={tab === 'mensajes' ? 'active' : ''} onClick={() => setTab('mensajes')}><Mail size={16}/> Mensajes{noLeidos > 0 && <b>{noLeidos}</b>}</button></div>

    {tab === 'asistencia' && <>
      {!yo.estudiantes.length && <div className="panel"><p>Todavía no tienes estudiantes a cargo. Comunícate con el colegio.</p></div>}
      {yo.estudiantes.length > 0 && <div className="toolbar fam-filtros">
        {yo.estudiantes.length > 1 ? <label className="filter-select"><Users size={15}/><select value={est} onChange={e => setEst(e.target.value)}>{yo.estudiantes.map(s => <option key={s.id} value={s.id}>{s.nombre} · {s.seccion}</option>)}</select></label>
          : <strong><Users size={15}/> {yo.estudiantes[0].nombre} · {yo.estudiantes[0].seccion}</strong>}
        <label className="filter-select"><select value={periodo ?? 0} onChange={e => setPeriodo(Number(e.target.value))}><option value={1}>I Período</option><option value={2}>II Período</option><option value={0}>Todo el año</option></select></label></div>}
      {est && <div className="panel"><div className="panel-head"><div><h2>Por materia</h2><p>Lecciones de las clases ya confirmadas. Matemática incluye las lecciones de FAE.</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>MATERIA</th><th>LECCIONES</th><th>PRESENTE</th><th>TARDÍAS</th><th>AUSENCIAS</th><th>JUSTIFICADAS</th><th>ESCAPADAS</th><th>AUSENTISMO</th></tr></thead><tbody>
          {(materias ?? []).map(m => <tr key={m.materia}><td><strong>{m.materia}</strong></td><td>{m.lecciones}</td><td>{m.presentes}</td><td>{m.tardias}</td><td>{m.ausencias_injustificadas}</td><td>{m.justificadas}</td><td>{m.escapadas}</td><td>{m.ausentismo ?? '0'} %</td></tr>)}
          {materias && !materias.length && <tr><td colSpan={8}>Todavía no hay clases confirmadas en este período.</td></tr>}
          {!materias && <tr><td colSpan={8}>Cargando…</td></tr>}</tbody></table></div></div>}
      {est && fechas.length > 0 && <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>Días con ausencias o tardías</h2><p>Las ausencias justificadas son las que registró la oficina del colegio.</p></div></div>
        <div className="table-wrap"><table><thead><tr><th>FECHA</th><th>MATERIA</th><th>LECCIONES</th><th>DETALLE</th></tr></thead><tbody>
          {fechas.map((f, i) => <tr key={i}><td>{dia(f.fecha)}</td><td>{f.materia}</td><td>{f.lecciones}</td><td>{[f.ausencias_injustificadas && `${f.ausencias_injustificadas} ausencia(s)`, f.justificadas && `${f.justificadas} justificada(s)`, f.tardias && `${f.tardias} tardía(s)`, f.escapadas && `${f.escapadas} escapada(s)`].filter(Boolean).join(' · ')}</td></tr>)}</tbody></table></div></div>}
    </>}

    {tab === 'conducta' && <div className="panel">
      <div className="panel-head"><div><h2>Incidencias de conducta</h2><p>Faltas registradas por el colegio según el Reglamento de Evaluación de los Aprendizajes (REAC 2026), con su rebajo de conducta.</p></div>
        {yo.estudiantes.length > 1 && <label className="filter-select"><Users size={15}/><select value={est} onChange={e => setEst(e.target.value)}>{yo.estudiantes.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</select></label>}</div>
      {incs === null ? <p className="buzon-vacio">Cargando…</p> : incs.length === 0 ? <p className="buzon-vacio">No hay incidencias registradas. ¡Muy bien!</p> :
        <div className="fam-incs">{incs.map((i, n) => { const k = COLOR_CATEGORIA[i.categoria];
          return <div key={n} className="fam-inc" style={{ borderLeftColor: k.dot }}>
            <div className="fam-inc-head"><strong>{dia(i.fecha)}</strong><span className="cat-pill" style={{ background: k.bg, color: k.text, borderColor: k.border }}><i style={{ background: k.dot }}/>{i.categoria}</span><span className="rebajo">−{i.rebajo_conducta} puntos</span></div>
            <p>{i.falta} <small>(art. {i.articulo})</small></p>{i.detalle && <p className="fam-inc-detalle">{i.detalle}</p>}
            <small>{i.accion_correctiva}</small></div>; })}
          <p className="fam-inc-total">Rebajo total: <strong>{incs.reduce((t, i) => t + i.rebajo_conducta, 0)} puntos</strong>. Si tiene dudas, escríbale al docente o comuníquese con la oficina.</p></div>}
    </div>}

    {tab === 'mensajes' && !abierto && <div className="panel"><div className="panel-head"><div><h2>Mensajes de los docentes</h2><p>{yo.respuestas_por_mensaje === 0 ? 'Puedes leer los mensajes; por ahora no se pueden responder desde aquí.' : `Puedes responder ${yo.respuestas_por_mensaje === 1 ? 'una vez' : `${yo.respuestas_por_mensaje} veces`} a cada mensaje del docente.`}</p></div></div>
      <div className="buzon-lista">{(hilos ?? []).map(h => <button key={h.id} className={`buzon-item ${h.no_leidos ? 'nuevo' : ''}`} onClick={() => void abrir(h.id)}>
        <div><strong>{h.asunto}</strong><span>{h.con} · {h.estudiante}</span></div><small>{hora(h.ultimo_mensaje_en)}{h.no_leidos > 0 && <b>{h.no_leidos}</b>}</small></button>)}
        {hilos && !hilos.length && <p className="buzon-vacio">No tienes mensajes.</p>}</div></div>}

    {tab === 'mensajes' && abierto && <div className="panel"><div className="panel-head"><div><h2>{abierto.asunto}</h2><p>{abierto.docente ?? 'Docente'} · {abierto.estudiante}</p></div>
      <button className="btn secondary small-btn" onClick={() => setAbierto(null)}><ArrowLeft size={15}/> Volver</button></div>
      <div className="buzon-hilo">{abierto.mensajes.map(m => <div key={m.id} className={`buzon-msg ${m.autor_tipo === 'encargado' ? 'mio' : ''}`}><p>{m.cuerpo}</p><small>{m.autor_tipo === 'encargado' ? 'Tú' : abierto.docente ?? 'Docente'} · {hora(m.creado_en)}</small></div>)}</div>
      {hiloActual?.puede_responder ? <div className="buzon-responder"><textarea rows={3} maxLength={2000} placeholder="Escribe tu respuesta…" value={respuesta} onChange={e => setRespuesta(e.target.value)}/>
        <button className="btn primary" disabled={ocupado || !respuesta.trim()} onClick={() => void responder()}><Send size={15}/> {ocupado ? 'Enviando…' : 'Enviar respuesta'}</button></div>
        : <p className="buzon-vacio">{yo.respuestas_por_mensaje === 0 ? 'Este buzón es solo de lectura.' : 'Ya respondiste a este mensaje. Si necesitas algo más, comunícate con el docente.'}</p>}</div>}
  </div></main>;
}
