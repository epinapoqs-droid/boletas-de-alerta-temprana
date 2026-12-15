'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Mail, Plus, Send, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Hilo = { id: string; asunto: string; estudiante: string; con: string; ultimo_mensaje_en: string; no_leidos: number };
type Detalle = { id: string; asunto: string; estudiante: string; encargado: string | null; mensajes: { id: string; autor_tipo: 'docente' | 'encargado'; cuerpo: string; creado_en: string }[] };
type Estudiante = { id: string; first_name: string; first_surname: string; second_surname: string; section_name: string };
type Encargado = { nombre: string; tiene_cuenta: boolean; parentesco: string } | null;

const hora = (t: string) => new Date(t).toLocaleString('es-CR', { timeZone: 'America/Costa_Rica', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const nombre = (e: Estudiante) => `${[e.first_surname, e.second_surname].filter(Boolean).join(' ')}, ${e.first_name}`;

// Buzón del docente: escribe al encargado de un estudiante de sus secciones. Solo él y la familia ven la conversación.
export default function BuzonPage() {
  const [hilos, setHilos] = useState<Hilo[] | null>(null); const [abierto, setAbierto] = useState<Detalle | null>(null);
  const [nuevo, setNuevo] = useState(false); const [estudiantes, setEstudiantes] = useState<Estudiante[] | null>(null);
  const [est, setEst] = useState(''); const [enc, setEnc] = useState<Encargado | undefined>(undefined); const [filtro, setFiltro] = useState('');
  const [asunto, setAsunto] = useState(''); const [cuerpo, setCuerpo] = useState('');
  const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [ocupado, setOcupado] = useState(false); const [recargar, setRecargar] = useState(0);

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const { data, error: e } = await createClient().rpc('buzon_mis_hilos');
      if (!vivo) return;
      if (e) { setError(e.message); setHilos([]); return; }
      setHilos(data as Hilo[]);
    })();
    return () => { vivo = false; };
  }, [recargar]);
  useEffect(() => {
    if (!nuevo || estudiantes) return; let vivo = true;
    void (async () => {
      const r = await fetch('/api/students');
      if (r.status === 401) { window.location.href = '/login'; return; }
      const d = await r.json().catch(() => []);
      if (vivo) setEstudiantes(r.ok ? (d as Estudiante[]) : []);
    })();
    return () => { vivo = false; };
  }, [nuevo, estudiantes]);
  useEffect(() => {
    if (!est) return; let vivo = true;
    void (async () => {
      const { data, error: e } = await createClient().rpc('encargado_de', { p_estudiante: est });
      if (vivo) setEnc(e ? null : (data as Encargado));
    })();
    return () => { vivo = false; };
  }, [est]);
  useEffect(() => { if (!aviso && !error) return; const t = setTimeout(() => { setAviso(''); setError(''); }, 5000); return () => clearTimeout(t); }, [aviso, error]);

  const lista = useMemo(() => (estudiantes ?? []).filter(e => !filtro || `${nombre(e)} ${e.section_name}`.toLowerCase().includes(filtro.toLowerCase()))
    .sort((a, b) => a.section_name.localeCompare(b.section_name, 'es', { numeric: true }) || nombre(a).localeCompare(nombre(b), 'es')), [estudiantes, filtro]);

  async function abrir(id: string) {
    setCuerpo('');
    const { data, error: e } = await createClient().rpc('buzon_hilo', { p_hilo: id });
    if (e) { setError(e.message); return; } setAbierto(data as Detalle); setNuevo(false); setRecargar(n => n + 1);
  }
  async function enviar() {
    if (!cuerpo.trim()) return;
    setOcupado(true);
    const sb = createClient();
    const { data, error: e } = abierto
      ? await sb.rpc('buzon_escribir', { p_estudiante: null, p_asunto: null, p_cuerpo: cuerpo.trim(), p_hilo: abierto.id })
      : await sb.rpc('buzon_escribir', { p_estudiante: est, p_asunto: asunto.trim(), p_cuerpo: cuerpo.trim() });
    setOcupado(false);
    if (e) { setError(e.message); return; }
    setAviso('Mensaje enviado.'); setAsunto(''); setEst(''); setEnc(undefined); await abrir(data as string);
  }

  return <main className="admin-shell"><div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow">COMUNICACIÓN CON LA FAMILIA</div><h1>Buzón</h1><p>Escribe al encargado de un estudiante de tus secciones. Solo tú y la familia ven la conversación; la familia responde una vez por cada mensaje tuyo.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href="/"><ArrowLeft size={16}/> Volver</Link>
        {!nuevo && <button className="btn primary" onClick={() => { setNuevo(true); setAbierto(null); setCuerpo(''); }}><Plus size={16}/> Nuevo mensaje</button>}</div></div>
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}

    {nuevo && <div className="panel"><div className="panel-head"><div><h2>Nuevo mensaje</h2><p>Elige el estudiante; el mensaje va a su encargado.</p></div><button className="btn secondary small-btn" onClick={() => setNuevo(false)}><X size={15}/> Cancelar</button></div>
      <div className="modal-body"><div className="student-form-grid">
        <label className="wide-field">Buscar estudiante<input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Nombre o sección…"/></label>
        <label className="wide-field">Estudiante<select value={est} onChange={e => { setEnc(undefined); setEst(e.target.value); }}><option value="">{estudiantes ? 'Selecciona el estudiante' : 'Cargando…'}</option>{lista.map(e => <option key={e.id} value={e.id}>{e.section_name} · {nombre(e)}</option>)}</select></label>
      </div>
      {est && enc === undefined && <p className="buzon-vacio">Buscando al encargado…</p>}
      {est && enc === null && <div className="asis-nota"><AlertTriangle size={15}/> Este estudiante no tiene encargado registrado. Pídelo a un auxiliar o al administrador.</div>}
      {est && enc && !enc.tiene_cuenta && <div className="asis-nota"><AlertTriangle size={15}/> {enc.nombre} ({enc.parentesco}) todavía no tiene cuenta: verá el mensaje cuando el colegio se la cree.</div>}
      {est && enc && <><p className="enc-para"><Mail size={15}/> Para: <strong>{enc.nombre}</strong> ({enc.parentesco})</p>
        <label>Asunto<input maxLength={150} value={asunto} onChange={e => setAsunto(e.target.value)} placeholder="Ej.: Ausencias en Matemática"/></label>
        <label className="textarea-label">Mensaje<textarea rows={5} maxLength={2000} value={cuerpo} onChange={e => setCuerpo(e.target.value)}/></label>
        <div className="panel-footer"><span className="result-count">{cuerpo.length}/2000</span><button className="btn primary" disabled={ocupado || !asunto.trim() || !cuerpo.trim()} onClick={() => void enviar()}><Send size={15}/> {ocupado ? 'Enviando…' : 'Enviar'}</button></div></>}
      </div></div>}

    {!nuevo && abierto && <div className="panel"><div className="panel-head"><div><h2>{abierto.asunto}</h2><p>{abierto.encargado ?? 'Encargado'} · {abierto.estudiante}</p></div>
      <button className="btn secondary small-btn" onClick={() => setAbierto(null)}><ArrowLeft size={15}/> Volver</button></div>
      <div className="buzon-hilo">{abierto.mensajes.map(m => <div key={m.id} className={`buzon-msg ${m.autor_tipo === 'docente' ? 'mio' : ''}`}><p>{m.cuerpo}</p><small>{m.autor_tipo === 'docente' ? 'Tú' : abierto.encargado ?? 'Encargado'} · {hora(m.creado_en)}</small></div>)}</div>
      <div className="buzon-responder"><textarea rows={3} maxLength={2000} placeholder="Escribe otro mensaje…" value={cuerpo} onChange={e => setCuerpo(e.target.value)}/>
        <button className="btn primary" disabled={ocupado || !cuerpo.trim()} onClick={() => void enviar()}><Send size={15}/> {ocupado ? 'Enviando…' : 'Enviar'}</button></div></div>}

    {!nuevo && !abierto && <div className="panel"><div className="panel-head"><div><h2>Conversaciones</h2><p>{hilos ? `${hilos.length} conversación(es)` : 'Cargando…'}</p></div></div>
      <div className="buzon-lista">{(hilos ?? []).map(h => <button key={h.id} className={`buzon-item ${h.no_leidos ? 'nuevo' : ''}`} onClick={() => void abrir(h.id)}>
        <div><strong>{h.asunto}</strong><span>{h.con} · {h.estudiante}</span></div><small>{hora(h.ultimo_mensaje_en)}{h.no_leidos > 0 && <b>{h.no_leidos}</b>}</small></button>)}
        {hilos && !hilos.length && <p className="buzon-vacio">Todavía no has escrito a ninguna familia. Usa «Nuevo mensaje».</p>}</div></div>}
  </div></main>;
}
