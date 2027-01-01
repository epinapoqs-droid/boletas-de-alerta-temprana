'use client';

import { useEffect, useMemo, useState } from 'react';
import AppShell from '@/app/components/app-shell';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { BookOpen, AlertTriangle, ArrowDownToLine, Check, Database, FileClock, KeyRound, Lock, Plus, Search, Unlock, UserPlus, Users, X, ListChecks } from 'lucide-react';
import EstadoSupabase from './estado-supabase';

type Docente = { id: string; id_externo: string; nombre: string; correo: string; es_admin: boolean; puede_crear_estudiantes: boolean; puede_ver_historial_ato: boolean; puede_respaldar: boolean; es_auxiliar: boolean; tipo_personal?: string; secciones: string; tiene_cuenta: boolean; ultimo_ingreso: string | null; bloqueado: boolean; es_yo: boolean };
type Credencial = { id_externo: string; nombre: string; correo: string; password: string | null; accion: string };
type Cargado = { ok: true; docentes: Docente[] } | { ok: false; error: string };

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init); const d = await r.json().catch(() => ({}));
  if (r.status === 401) { window.location.assign('/login'); throw new Error('Tu sesión terminó.'); }
  if (!r.ok) throw new Error(d.error || 'Ocurrió un error.');
  return d as T;
}
async function cargar(): Promise<Cargado> {
  try { return { ok: true, docentes: await api<Docente[]>('/api/admin/docentes') }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'No se pudo cargar.' }; }
}
const fechaCorta = (iso: string | null) => iso ? new Date(iso).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' }) : '—';
const json = (body: unknown): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Panel del administrador: cuentas de los docentes del colegio.
export default function AdminPage() {
  const [docentes, setDocentes] = useState<Docente[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const [busca, setBusca] = useState(''); const [elegidos, setElegidos] = useState<string[]>([]);
  const [credenciales, setCredenciales] = useState<Credencial[]>([]);
  const [manual, setManual] = useState<Docente | null>(null); const [passManual, setPassManual] = useState('');
  const [nuevo, setNuevo] = useState(false); const [form, setForm] = useState({ nombre: '', apellido1: '', apellido2: '', correo: '' });
  const [ocupado, setOcupado] = useState(false);

  function aplicar(r: Cargado) { if (r.ok) setDocentes(r.docentes); else setError(r.error); setCargando(false); }
  async function recargar() { aplicar(await cargar()); }
  useEffect(() => { let vivo = true; void cargar().then(r => { if (vivo) aplicar(r); }); return () => { vivo = false; }; }, []);

  const lista = useMemo(() => docentes.filter(d => !busca || `${d.nombre} ${d.correo} ${d.secciones} ${d.id_externo}`.toLowerCase().includes(busca.toLowerCase())), [docentes, busca]);
  const sinCuenta = docentes.filter(d => !d.tiene_cuenta).length;
  // «Marcar todos» actúa sobre la lista que se ve (respeta la búsqueda).
  const todosMarcados = lista.length > 0 && lista.every(d => elegidos.includes(d.id));
  const marcarTodos = () => setElegidos(cur => todosMarcados ? cur.filter(id => !lista.some(d => d.id === id)) : [...new Set([...cur, ...lista.map(d => d.id)])]);
  const marcarSinCuenta = () => setElegidos(docentes.filter(d => !d.tiene_cuenta).map(d => d.id));
  const alternar = (id: string) => setElegidos(cur => cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]);

  async function ejecutar<T>(f: () => Promise<T>, ok?: (r: T) => void) {
    setOcupado(true); setError(''); setAviso('');
    try { const r = await f(); ok?.(r); await recargar(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Ocurrió un error.'); }
    finally { setOcupado(false); }
  }
  function crearAlAzar(ids: string[]) {
    if (!ids.length) { setError('Elige al menos un docente.'); return; }
    if (!window.confirm(`Se creará la cuenta o se cambiará la contraseña de ${ids.length} docente(s) con una contraseña al azar. Si ya tenían cuenta, la anterior deja de servir. ¿Seguir?`)) return;
    void ejecutar(() => api<Credencial[]>('/api/admin/cuentas', json({ docente_ids: ids, modo: 'azar' })), r => { setCredenciales(r); setElegidos([]); setAviso(`Listo: ${r.length} cuenta(s). Descarga el Excel para entregar las contraseñas.`); });
  }
  function guardarManual(event: FormEvent) {
    event.preventDefault(); if (!manual) return;
    void ejecutar(() => api<Credencial[]>('/api/admin/cuentas', json({ docente_ids: [manual.id], modo: 'manual', password: passManual })), r => { setCredenciales(r); setManual(null); setPassManual(''); setAviso('Contraseña asignada.'); });
  }
  function bloquear(d: Docente) {
    const accion = d.bloqueado ? 'desbloquear' : 'bloquear';
    if (!window.confirm(`¿Seguro que quieres ${accion} a ${d.nombre}?`)) return;
    void ejecutar(() => api('/api/admin/bloqueo', json({ docente_id: d.id, bloquear: !d.bloqueado })), () => setAviso(d.bloqueado ? 'Cuenta desbloqueada.' : 'Cuenta bloqueada.'));
  }
  function agregar(event: FormEvent) {
    event.preventDefault();
    void ejecutar(() => api<Credencial>('/api/admin/docentes', json(form)), r => { setCredenciales([r]); setNuevo(false); setForm({ nombre: '', apellido1: '', apellido2: '', correo: '' }); setAviso('Docente agregado. Asígnale su sección en la base escolar.'); });
  }
  function permisoCrear(d: Docente) {
    const nuevo = !d.puede_crear_estudiantes;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, puede_crear_estudiantes: nuevo })), () => setAviso(nuevo ? `${d.nombre} ya puede crear estudiantes.` : `${d.nombre} ya no puede crear estudiantes.`));
  }
  function permisoHistorial(d: Docente) {
    const nuevo = !d.puede_ver_historial_ato;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, puede_ver_historial_ato: nuevo })), () => setAviso(nuevo ? `${d.nombre} ya puede ver el historial ATO de los estudiantes.` : `${d.nombre} ya no ve el historial ATO.`));
  }
  function permisoRespaldo(d: Docente) {
    const nuevo = !d.puede_respaldar;
    if (nuevo && !window.confirm(`${d.nombre} podrá descargar la bitácora mensual y el respaldo completo del colegio (datos de todos los estudiantes). ¿Dar el permiso?`)) return;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, puede_respaldar: nuevo })), () => setAviso(nuevo ? `${d.nombre} ya puede descargar la bitácora y el respaldo.` : `${d.nombre} ya no puede descargar la bitácora ni el respaldo.`));
  }
  function permisoAuxiliar(d: Docente) {
    const nuevo = !d.es_auxiliar;
    if (nuevo && !window.confirm(`${d.nombre} será auxiliar: verá la asistencia de todo el colegio, podrá justificar ausencias, cambiar el período y crear cuentas de encargados. ¿Dar el permiso?`)) return;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, es_auxiliar: nuevo })), () => setAviso(nuevo ? `${d.nombre} ya es auxiliar de asistencia.` : `${d.nombre} ya no es auxiliar.`));
  }
  function permisoAdministrativo(d: Docente) {
    const nuevo = d.tipo_personal !== 'administrativo';
    if (nuevo && !window.confirm(`${d.nombre} quedará como personal administrativo: entra directo al Panel de soporte (asigna secciones y materias, listas de asistencia, familias), sin boletas, incidencias ni buzón. También queda como auxiliar. ¿Continuar?`)) return;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, tipo_personal: nuevo ? 'administrativo' : 'docente' })), () => setAviso(nuevo ? `${d.nombre} ya es personal administrativo (y auxiliar).` : `${d.nombre} vuelve a ser docente. Sigue como auxiliar: quítalo aparte si hace falta.`));
  }
  function permisoApoyo(d: Docente) {
    const nuevo = d.tipo_personal !== 'apoyo';
    if (nuevo && !window.confirm(`${d.nombre} quedará como docente de apoyo: verá y descargará las listas de estudiantes, la asistencia y las boletas ATO de TODO el colegio, sin poder cambiar nada. Se le quitan los permisos de auxiliar, crear estudiantes y respaldo. ¿Continuar?`)) return;
    void ejecutar(() => api('/api/admin/permisos', json({ docente_id: d.id, tipo_personal: nuevo ? 'apoyo' : 'docente' })), () => setAviso(nuevo ? `${d.nombre} ya es docente de apoyo.` : `${d.nombre} vuelve a ser docente.`));
  }
  async function descargarExcel() {
    setError('');
    const r = await fetch('/api/admin/credenciales', json(credenciales));
    if (!r.ok) { setError('No se pudo preparar el Excel.'); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement('a'); a.href = url; a.download = `credenciales_docentes_${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  return <AppShell active="admin">
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRACIÓN</div><h1>Cuentas de docentes</h1><p>Crea el usuario de cada docente (su correo institucional) y su contraseña, cámbiala o bloquea la entrada.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href="/admin/base"><Database size={16}/> Cargar base escolar</Link><Link className="btn secondary" href="/admin/encargados"><Users size={16}/> Encargados</Link><Link className="btn secondary" href="/admin/catalogo"><BookOpen size={16}/> Catálogo de materias</Link><Link className="btn secondary" href="/respaldo"><FileClock size={16}/> Bitácora y respaldo</Link><button className="btn secondary" onClick={() => setNuevo(true)}><UserPlus size={16}/> Agregar docente</button><button className="btn primary" disabled={ocupado || !sinCuenta} onClick={() => crearAlAzar(docentes.filter(d => !d.tiene_cuenta).map(d => d.id))}><Plus size={16}/> Crear las {sinCuenta} cuentas que faltan</button></div></div>
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}
    <div className="privacy-note"><span className="privacy-dot"/><span><strong>Contraseña:</strong> tres palabras y cuatro números al azar (como mesa-tigre-lago-4827), distinta para cada docente. Al entrar por primera vez, la app le pide elegir la suya. Las contraseñas se muestran una sola vez y no se guardan en ningún lado. <strong>Crea estudiantes:</strong> marca la casilla de quien puede agregar estudiantes nuevos. Mover estudiantes de sección es solo de los auxiliares y la administración. <strong>Historial ATO:</strong> quien tenga la casilla ve, al crear una boleta, cuántas boletas ATO tiene ya el estudiante; los demás no ven nada. <strong>Respaldo:</strong> quien la tenga puede descargar la bitácora mensual y el respaldo completo del colegio. <strong>Administrativo:</strong> personal sin clases que trabaja en el Panel de soporte (asigna secciones y materias); también queda como auxiliar. <strong>Apoyo:</strong> docente de apoyo, sin clases: ve y descarga todas las secciones, pero no puede cambiar nada.</span></div>
    <EstadoSupabase/>

    {credenciales.length > 0 && <div className="panel admin-creds"><div className="panel-head"><div><h2>Contraseñas para entregar</h2><p>Descárgalas ahora: al salir de esta página no se pueden volver a ver.</p></div><div className="row-actions"><button className="btn primary small-btn" onClick={() => void descargarExcel()}><ArrowDownToLine size={15}/> Descargar Excel</button><button className="icon-button" aria-label="Cerrar" onClick={() => setCredenciales([])}><X size={16}/></button></div></div>
      <div className="table-wrap"><table><thead><tr><th>DOCENTE</th><th>USUARIO</th><th>CONTRASEÑA</th><th>RESULTADO</th></tr></thead><tbody>{credenciales.map(c => <tr key={c.correo}><td>{c.nombre}</td><td>{c.correo}</td><td><code>{c.password ?? '—'}</code></td><td>{c.accion}</td></tr>)}</tbody></table></div></div>}

    <div className="panel directory-panel"><div className="toolbar"><div className="search-field"><Search size={17}/><input placeholder="Buscar docente, correo o sección…" value={busca} onChange={e => setBusca(e.target.value)}/></div>
      <button className="btn secondary small-btn" disabled={ocupado || !lista.length} onClick={marcarTodos}><ListChecks size={15}/> {todosMarcados ? 'Quitar todos' : `Marcar todos (${lista.length})`}</button>
      {sinCuenta > 0 && <button className="btn secondary small-btn" disabled={ocupado} onClick={marcarSinCuenta}>Solo los sin cuenta ({sinCuenta})</button>}
      <button className="btn primary small-btn" disabled={ocupado || !elegidos.length} onClick={() => crearAlAzar(elegidos)}><KeyRound size={15}/> Crear o restablecer ({elegidos.length})</button>
      <span className="result-count">{docentes.length} docentes · {sinCuenta} sin cuenta</span></div>
      <div className="table-wrap"><table><thead><tr><th><input type="checkbox" aria-label="Marcar o quitar a todos los docentes de la lista" title="Marcar todos" checked={todosMarcados} disabled={!lista.length} onChange={marcarTodos}/></th><th>DOCENTE</th><th>USUARIO (CORREO)</th><th>SECCIÓN GUÍA</th><th>CUENTA</th><th title="Puede agregar estudiantes nuevos">CREA ESTUDIANTES</th><th title="Ve cuántas boletas ATO tiene ya el estudiante al crear una">HISTORIAL ATO</th><th title="Descarga la bitácora mensual y el respaldo completo">RESPALDO</th><th title="Lleva la asistencia del colegio: ve toda, justifica, cambia el período y crea cuentas de encargados">AUXILIAR</th><th title="Personal sin clases: entra directo al Panel de soporte">ADMINISTRATIVO</th><th title="Sin clases: ve y descarga todo el colegio, sin cambiar nada">APOYO</th><th>ÚLTIMO INGRESO</th><th/></tr></thead><tbody>
        {lista.map(d => <tr key={d.id}><td><input type="checkbox" aria-label={`Elegir a ${d.nombre}`} checked={elegidos.includes(d.id)} onChange={() => alternar(d.id)}/></td>
          <td><strong>{d.nombre}</strong>{d.es_admin && <span className="chip-admin">admin</span>}<br/><small>{d.id_externo}</small></td><td>{d.correo}</td><td>{d.secciones || '—'}</td>
          <td>{d.bloqueado ? <span className="status-pill status-red">Bloqueada</span> : d.tiene_cuenta ? <span className="status-pill status-green">Activa</span> : <span className="status-pill status-gray">Sin cuenta</span>}</td>
          <td>{d.es_admin ? <small>siempre</small> : <input type="checkbox" aria-label={`Permitir que ${d.nombre} cree estudiantes`} title="Puede agregar estudiantes nuevos" disabled={ocupado} checked={d.puede_crear_estudiantes} onChange={() => permisoCrear(d)}/>}</td>
          <td>{d.es_admin ? <small>siempre</small> : <input type="checkbox" aria-label={`Permitir que ${d.nombre} vea el historial ATO`} title="Ve cuántas boletas ATO tiene ya el estudiante" disabled={ocupado} checked={d.puede_ver_historial_ato} onChange={() => permisoHistorial(d)}/>}</td>
          <td>{d.es_admin ? <small>siempre</small> : <input type="checkbox" aria-label={`Permitir que ${d.nombre} descargue la bitácora y el respaldo`} title="Descarga la bitácora mensual y el respaldo completo" disabled={ocupado} checked={d.puede_respaldar} onChange={() => permisoRespaldo(d)}/>}</td>
          <td>{d.es_admin ? <small>siempre</small> : <input type="checkbox" aria-label={`Hacer a ${d.nombre} auxiliar de asistencia`} title="Lleva la asistencia del colegio" disabled={ocupado} checked={!!d.es_auxiliar} onChange={() => permisoAuxiliar(d)}/>}</td>
          <td>{d.es_admin ? <small>—</small> : <input type="checkbox" aria-label={`Marcar a ${d.nombre} como personal administrativo`} title="Entra directo al Panel de soporte" disabled={ocupado} checked={d.tipo_personal === 'administrativo'} onChange={() => permisoAdministrativo(d)}/>}</td>
          <td>{d.es_admin ? <small>—</small> : <input type="checkbox" aria-label={`Marcar a ${d.nombre} como docente de apoyo`} title="Ve y descarga todo el colegio, sin cambiar nada" disabled={ocupado} checked={d.tipo_personal === 'apoyo'} onChange={() => permisoApoyo(d)}/>}</td>
          <td>{fechaCorta(d.ultimo_ingreso)}</td>
          <td><div className="row-actions"><button className="icon-button" title="Escribir una contraseña" aria-label="Escribir una contraseña" onClick={() => { setManual(d); setPassManual(''); }}><KeyRound size={15}/></button>{d.tiene_cuenta && !d.es_yo && <button className="icon-button danger-icon" title={d.bloqueado ? 'Desbloquear' : 'Bloquear'} aria-label={d.bloqueado ? 'Desbloquear' : 'Bloquear'} onClick={() => bloquear(d)}>{d.bloqueado ? <Unlock size={15}/> : <Lock size={15}/>}</button>}</div></td></tr>)}
      </tbody></table>{cargando ? <div className="empty-state">Cargando docentes…</div> : !lista.length && <div className="empty-state"><div className="empty-icon"><Users size={22}/></div><strong>No hay docentes para mostrar</strong></div>}</div></div>

    {manual && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setManual(null); }}><form className="modal student-modal" onSubmit={guardarManual}><div className="modal-head"><div><div className="eyebrow">CONTRASEÑA</div><h2>{manual.nombre}</h2><p>Usuario: {manual.correo}. {manual.tiene_cuenta ? 'Se reemplaza su contraseña actual.' : 'Se crea su cuenta con esta contraseña.'}</p></div><button type="button" className="icon-button" onClick={() => setManual(null)}><X size={19}/></button></div>
      <div className="modal-body"><label>Nueva contraseña (mínimo 8 caracteres)<input type="text" required minLength={8} maxLength={72} autoComplete="off" value={passManual} onChange={e => setPassManual(e.target.value)}/></label></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={() => setManual(null)}>Cancelar</button><button className="btn primary" type="submit" disabled={ocupado}><Check size={16}/> Guardar</button></div></form></div>}

    {nuevo && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setNuevo(false); }}><form className="modal student-modal" onSubmit={agregar}><div className="modal-head"><div><div className="eyebrow">NUEVO DOCENTE</div><h2>Agregar docente</h2><p>Para alguien que no venía en la base escolar. Se le crea la cuenta con una contraseña al azar.</p></div><button type="button" className="icon-button" onClick={() => setNuevo(false)}><X size={19}/></button></div>
      <div className="modal-body"><div className="student-form-grid"><label>Nombre<input required maxLength={80} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}/></label><label>Primer apellido<input required maxLength={80} value={form.apellido1} onChange={e => setForm({ ...form, apellido1: e.target.value })}/></label><label>Segundo apellido<input maxLength={80} value={form.apellido2} onChange={e => setForm({ ...form, apellido2: e.target.value })}/></label><label>Correo institucional<input type="email" required value={form.correo} onChange={e => setForm({ ...form, correo: e.target.value })}/></label></div></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={() => setNuevo(false)}>Cancelar</button><button className="btn primary" type="submit" disabled={ocupado}><UserPlus size={16}/> Agregar y crear cuenta</button></div></form></div>}
  </AppShell>;
}
