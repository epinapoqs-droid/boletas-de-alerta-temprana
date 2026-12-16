'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/app/components/app-shell';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowDownToLine, ArrowLeft, Check, KeyRound, Lock, Mail, Pencil, Search, Unlock, UserMinus, UserPlus, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Fila = { estudiante_id: string; estudiante: string; seccion: string; nivel_orden: number; encargado_id: string | null; cedula: string | null; encargado: string | null;
  parentesco: string | null; telefono: string | null; correo_avisos: string | null; tiene_cuenta: boolean | null; estado: string | null; hermanos: number | null;
  texto_nombre: string; texto_telefono: string; texto_correo: string };
type Credencial = { id_externo: string; nombre: string; correo: string; password: string | null; accion: string };
type Me = { es_admin: boolean; es_auxiliar?: boolean; colegio: string };
const VACIO = { cedula: '', nombre: '', apellido1: '', apellido2: '', telefono: '', correo_avisos: '', parentesco: 'madre' };
const PARENTESCOS = ['madre', 'padre', 'tutor legal', 'otro'];

// Separa "Ana María Mora Solís" en nombre(s) y dos apellidos (sugerencia; se corrige a mano).
function partir(t: string) {
  const p = t.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return { nombre: p[0] ?? '', apellido1: '', apellido2: '' };
  if (p.length === 2) return { nombre: p[0], apellido1: p[1], apellido2: '' };
  return { nombre: p.slice(0, p.length - 2).join(' '), apellido1: p[p.length - 2], apellido2: p[p.length - 1] };
}

// Encargados (padres de familia): uno por estudiante, entra con su cédula. Solo admin y auxiliares.
export default function EncargadosPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const [buscar, setBuscar] = useState(''); const [seccion, setSeccion] = useState(''); const [soloSin, setSoloSin] = useState(false);
  const [editar, setEditar] = useState<Fila | null>(null); const [form, setForm] = useState({ ...VACIO }); const [ocupado, setOcupado] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]); const [creds, setCreds] = useState<Credencial[] | null>(null);
  const [regla, setRegla] = useState<number | null>(null);

  async function cargar() {
    const sb = createClient();
    const r = await fetch('/api/me');
    if (r.status === 401) { window.location.href = '/login'; return; }
    const m = await r.json().catch(() => null) as Me | null;
    setMe(m);
    const { data, error: e } = await sb.rpc('encargados_del_colegio');
    if (e) { setError(e.message || 'No se pudo cargar la lista.'); setFilas([]); return; }
    setFilas(data as Fila[]);
    const aj = await sb.from('buzon_ajustes').select('respuestas_por_mensaje').maybeSingle();
    setRegla((aj.data as { respuestas_por_mensaje?: number } | null)?.respuestas_por_mensaje ?? 1);
  }
  useEffect(() => { let vivo = true; void (async () => { if (vivo) await cargar(); })(); return () => { vivo = false; }; }, []);
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 4500); return () => clearTimeout(t); }, [aviso]);

  const secciones = useMemo(() => [...new Map((filas ?? []).filter(f => f.seccion).map(f => [f.seccion, f.nivel_orden])).entries()]
    .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], 'es', { numeric: true })).map(x => x[0]), [filas]);
  const vista = useMemo(() => (filas ?? []).filter(f => (!seccion || f.seccion === seccion) && (!soloSin || !f.encargado_id)
    && (!buscar || `${f.estudiante} ${f.encargado ?? ''} ${f.cedula ?? ''} ${f.texto_nombre}`.toLowerCase().includes(buscar.toLowerCase()))), [filas, seccion, soloSin, buscar]);
  const conEncargado = (filas ?? []).filter(f => f.encargado_id).length;
  const conCuenta = (filas ?? []).filter(f => f.tiene_cuenta).length;

  function abrir(f: Fila) {
    setEditar(f);
    setForm(f.encargado_id
      ? { cedula: f.cedula ?? '', ...partir(f.encargado ?? ''), telefono: f.telefono ?? '', correo_avisos: f.correo_avisos ?? '', parentesco: f.parentesco ?? 'otro' }
      : { ...VACIO, ...partir(f.texto_nombre || ''), telefono: f.texto_telefono || '', correo_avisos: f.texto_correo || '' });
  }
  async function guardar(ev: FormEvent) {
    ev.preventDefault(); if (!editar) return;
    const cedula = form.cedula.trim();
    if (!/^[0-9]{9,12}$/.test(cedula)) { setError('Cédula en formato oficial: solo números, sin guiones ni espacios, con los ceros (9 a 12 dígitos).'); return; }
    setOcupado(true); setError('');
    const { error: e } = await createClient().rpc('guardar_encargado', { p: { ...form, cedula, estudiante_id: editar.estudiante_id } });
    setOcupado(false);
    if (e) { setError(e.message || 'No se pudo guardar.'); return; }
    setEditar(null); setAviso(`Encargado guardado para ${editar.estudiante}.`); await cargar();
  }
  async function quitar(f: Fila) {
    if (!window.confirm(`¿Quitar a ${f.encargado} como encargado de ${f.estudiante}? Deja de ver su asistencia (queda en el historial).`)) return;
    const { error: e } = await createClient().rpc('quitar_encargado', { p_estudiante: f.estudiante_id });
    if (e) { setError(e.message); return; } setAviso('Encargado quitado.'); await cargar();
  }
  async function activar(f: Fila) {
    const activo = f.estado !== 'active';
    if (!activo && !window.confirm(`¿Desactivar la cuenta de ${f.encargado}? No podrá ver nada hasta que la actives de nuevo.`)) return;
    const { error: e } = await createClient().rpc('estado_encargado', { p_encargado: f.encargado_id, p_activo: activo });
    if (e) { setError(e.message); return; } setAviso(activo ? 'Cuenta activada.' : 'Cuenta desactivada.'); await cargar();
  }
  async function crearCuentas() {
    const ids = [...new Set((filas ?? []).filter(f => marcados.includes(f.estudiante_id) && f.encargado_id).map(f => f.encargado_id!))];
    if (!ids.length) { setError('Marca estudiantes que ya tengan encargado.'); return; }
    if (!window.confirm(`¿Crear la cuenta o poner contraseña nueva a ${ids.length} encargado(s)? Si ya tenían cuenta, la contraseña anterior deja de servir.`)) return;
    setOcupado(true); setError('');
    try {
      const r = await fetch('/api/admin/encargados/cuentas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ encargado_ids: ids }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setError(d.error || 'No se pudieron crear las cuentas.'); return; }
      setCreds(d as Credencial[]); setMarcados([]); await cargar();
    } finally { setOcupado(false); }
  }
  async function bajarExcel() {
    if (!creds) return;
    const r = await fetch('/api/admin/credenciales?tipo=familia', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(creds) });
    if (!r.ok) { setError('No se pudo armar el Excel.'); return; }
    const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a');
    a.href = url; a.download = `credenciales_familias_${new Date().toISOString().slice(0, 10)}.xlsx`; a.click(); URL.revokeObjectURL(url);
  }
  async function cambiarRegla(n: number) {
    if (!window.confirm(n === 0 ? '¿Poner el buzón en solo lectura? Las familias no podrán responder.' : `¿Permitir ${n} respuesta(s) de la familia por cada mensaje del docente?`)) return;
    const { error: e } = await createClient().rpc('cambiar_ajustes_buzon', { p_respuestas: n });
    if (e) { setError(e.message); return; } setRegla(n); setAviso('Regla del buzón cambiada.');
  }
  const todosVista = vista.filter(f => f.encargado_id).map(f => f.estudiante_id);

  return <AppShell active="encargados">
    <div className="page-heading"><div><div className="eyebrow">FAMILIAS</div><h1>Encargados</h1><p>Un encargado por estudiante. Entra con su cédula y ve solo la asistencia oficial de sus hijos y los mensajes de sus docentes. Si dos padres lo atienden, comparten la misma cuenta.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href={me?.es_admin ? '/admin' : '/'}><ArrowLeft size={16}/> Volver</Link></div></div>
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}

    {filas && <div className="enc-resumen"><span><strong>{filas.length}</strong> estudiantes</span><span><strong>{conEncargado}</strong> con encargado</span><span><strong>{conCuenta}</strong> con cuenta</span>
      {me?.es_admin && regla !== null && <label className="enc-regla"><Mail size={15}/> Respuestas de la familia por mensaje:
        <select value={regla} onChange={e => void cambiarRegla(Number(e.target.value))}>{[0, 1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n === 0 ? '0 (solo lectura)' : n}</option>)}</select></label>}</div>}

    {creds && <div className="panel" style={{ marginBottom: 15 }}><div className="panel-head"><div><h2><KeyRound size={18}/> Contraseñas para entregar</h2><p>Se muestran una sola vez. Descárgalas ahora y entrégalas en persona. El usuario es la cédula; entran en la pestaña «Familia».</p></div>
      <div className="heading-actions"><button className="btn primary small-btn" onClick={() => void bajarExcel()}><ArrowDownToLine size={15}/> Descargar Excel</button><button className="btn secondary small-btn" onClick={() => { if (window.confirm('¿Cerrar? Las contraseñas ya no se podrán ver.')) setCreds(null); }}><X size={15}/> Cerrar</button></div></div>
      <div className="table-wrap"><table><thead><tr><th>SECCIÓN</th><th>ENCARGADO</th><th>CÉDULA</th><th>CONTRASEÑA</th><th>RESULTADO</th></tr></thead><tbody>
        {creds.map((c, i) => <tr key={i}><td>{c.id_externo}</td><td>{c.nombre}</td><td>{c.correo}</td><td><code>{c.password ?? '—'}</code></td><td>{c.accion}</td></tr>)}</tbody></table></div></div>}

    <div className="panel directory-panel"><div className="toolbar"><div className="search-field"><Search size={17}/><input placeholder="Estudiante, encargado o cédula…" value={buscar} onChange={e => setBuscar(e.target.value)}/></div>
      <label className="filter-select"><select value={seccion} onChange={e => setSeccion(e.target.value)}><option value="">Todas las secciones</option>{secciones.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
      <label className="enc-check"><input type="checkbox" checked={soloSin} onChange={e => setSoloSin(e.target.checked)}/> Solo sin encargado</label>
      <button className="btn primary small-btn" disabled={ocupado || !marcados.length} onClick={() => void crearCuentas()}><KeyRound size={15}/> Crear cuenta / nueva contraseña ({marcados.length})</button></div>
      <div className="table-wrap"><table><thead><tr>
        <th><input type="checkbox" aria-label="Marcar todos los de la vista" checked={todosVista.length > 0 && todosVista.every(id => marcados.includes(id))} onChange={e => setMarcados(e.target.checked ? [...new Set([...marcados, ...todosVista])] : marcados.filter(id => !todosVista.includes(id)))}/></th>
        <th>ESTUDIANTE</th><th>SECCIÓN</th><th>ENCARGADO</th><th>CÉDULA</th><th>CUENTA</th><th/></tr></thead><tbody>
        {vista.map(f => <tr key={f.estudiante_id}>
          <td><input type="checkbox" disabled={!f.encargado_id} aria-label={`Marcar a ${f.estudiante}`} checked={marcados.includes(f.estudiante_id)} onChange={e => setMarcados(e.target.checked ? [...marcados, f.estudiante_id] : marcados.filter(x => x !== f.estudiante_id))}/></td>
          <td><strong>{f.estudiante}</strong></td><td>{f.seccion || '—'}</td>
          <td>{f.encargado_id ? <>{f.encargado}<small className="enc-sub">{f.parentesco}{(f.hermanos ?? 0) > 1 ? ` · ${f.hermanos} estudiantes a cargo` : ''}</small></> : <span className="enc-sin">Sin encargado{f.texto_nombre ? ` (en la base: ${f.texto_nombre})` : ''}</span>}</td>
          <td>{f.cedula ?? '—'}</td>
          <td>{!f.encargado_id ? '—' : f.estado !== 'active' ? <span className="status-pill status-gray">Desactivada</span> : f.tiene_cuenta ? <span className="status-pill status-green">Con cuenta</span> : <span className="status-pill status-amber">Sin cuenta</span>}</td>
          <td><div className="row-actions">
            <button className="btn secondary small-btn" onClick={() => abrir(f)}>{f.encargado_id ? <><Pencil size={14}/> Editar</> : <><UserPlus size={14}/> Asignar</>}</button>
            {f.encargado_id && <button className="btn secondary small-btn" title={f.estado === 'active' ? 'Desactivar cuenta' : 'Activar cuenta'} onClick={() => void activar(f)}>{f.estado === 'active' ? <Lock size={14}/> : <Unlock size={14}/>}</button>}
            {f.encargado_id && <button className="btn secondary small-btn" title="Quitar encargado" onClick={() => void quitar(f)}><UserMinus size={14}/></button>}
          </div></td></tr>)}
        {filas && !vista.length && <tr><td colSpan={7}>No hay estudiantes con ese filtro.</td></tr>}
        {!filas && <tr><td colSpan={7}>Cargando…</td></tr>}</tbody></table></div></div>

    <div className="privacy-note"><span className="privacy-dot"/><span><strong>Qué ve la familia:</strong> la asistencia confirmada y oficial de sus estudiantes (sin la «P roja» de FAE, sin las justificaciones del registro propio del docente y sin boletas ATO) y los mensajes que le escriben sus docentes. Responde una vez por mensaje y no inicia conversaciones.</span></div>

    {editar && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setEditar(null); }}><form className="modal student-modal" onSubmit={e => void guardar(e)}>
      <div className="modal-head"><div><div className="eyebrow">ENCARGADO</div><h2>{editar.estudiante}</h2><p>{editar.seccion} · Si la cédula ya existe (un hermano), se usa el mismo encargado y la misma cuenta.</p></div><button type="button" className="icon-button" onClick={() => setEditar(null)}><X size={18}/></button></div>
      <div className="modal-body"><div className="student-form-grid">
        <label>Cédula (solo números)<input required inputMode="numeric" pattern="[0-9]{9,12}" maxLength={12} value={form.cedula} onChange={e => setForm({ ...form, cedula: e.target.value.replace(/[^0-9]/g, '') })} placeholder="012340567"/></label>
        <label>Parentesco<select value={form.parentesco} onChange={e => setForm({ ...form, parentesco: e.target.value })}>{PARENTESCOS.map(p => <option key={p} value={p}>{p}</option>)}</select></label>
        <label>Nombre<input required maxLength={80} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}/></label>
        <label>Primer apellido<input maxLength={80} value={form.apellido1} onChange={e => setForm({ ...form, apellido1: e.target.value })}/></label>
        <label>Segundo apellido<input maxLength={80} value={form.apellido2} onChange={e => setForm({ ...form, apellido2: e.target.value })}/></label>
        <label>Teléfono<input maxLength={40} value={form.telefono} onChange={e => setForm({ ...form, telefono: e.target.value })}/></label>
        <label className="wide-field">Correo para avisos (opcional)<input type="email" maxLength={200} value={form.correo_avisos} onChange={e => setForm({ ...form, correo_avisos: e.target.value })}/></label>
      </div></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={() => setEditar(null)}>Cancelar</button><button className="btn primary" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : <><Check size={16}/> Guardar</>}</button></div></form></div>}
  </AppShell>;
}
