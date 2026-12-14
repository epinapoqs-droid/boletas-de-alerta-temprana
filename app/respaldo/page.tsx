'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowDownToLine, ArrowLeft, Check, DatabaseBackup, FileClock, FolderOpen, FolderSync, X } from 'lucide-react';

type Bitacora = { id: string; mes: string; origen: 'automatico' | 'manual'; generado_en: string; total: number; sha256: string; generado_por: string; archivo: string };
type Descarga = { id: string; descargado_en: string; bytes: number; sha256: string; origen: 'web' | 'github'; por: string };
type Datos = { bitacoras: Bitacora[]; descargas: Descarga[]; ultimo?: { dias: number | null; aviso: boolean; limite: number } };
type Cargado = { ok: true; datos: Datos } | { ok: false; error: string };

// Acceso a carpetas del navegador (Chrome y Edge en computadora). Tipos mínimos: no todos los navegadores lo tienen.
type Permiso = 'granted' | 'denied' | 'prompt';
type Archivo = { createWritable(): Promise<{ write(d: Blob): Promise<void>; close(): Promise<void> }> };
type Carpeta = {
  name: string;
  getDirectoryHandle(n: string, o?: { create?: boolean }): Promise<Carpeta>;
  getFileHandle(n: string, o?: { create?: boolean }): Promise<Archivo>;
  queryPermission(o: { mode: 'readwrite' }): Promise<Permiso>;
  requestPermission(o: { mode: 'readwrite' }): Promise<Permiso>;
};
type ConSelector = Window & { showDirectoryPicker?: (o?: { id?: string; mode?: 'readwrite' }) => Promise<Carpeta> };

// La carpeta elegida se recuerda en este navegador (IndexedDB), no se manda a ningún servidor.
function idb<T>(modo: IDBTransactionMode, f: (st: IDBObjectStore) => IDBRequest): Promise<T> {
  return new Promise((ok, mal) => {
    const abrir = indexedDB.open('boletas-respaldo', 1);
    abrir.onupgradeneeded = () => abrir.result.createObjectStore('carpetas');
    abrir.onerror = () => mal(abrir.error);
    abrir.onsuccess = () => { const tx = abrir.result.transaction('carpetas', modo); const r = f(tx.objectStore('carpetas')); r.onsuccess = () => ok(r.result as T); r.onerror = () => mal(r.error); };
  });
}
const leerCarpeta = () => idb<Carpeta | undefined>('readonly', st => st.get('respaldo')).catch(() => undefined);
const guardarCarpeta = (c: Carpeta) => idb('readwrite', st => st.put(c, 'respaldo'));

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init); const d = await r.json().catch(() => ({}));
  if (r.status === 401) { window.location.assign('/login'); throw new Error('Tu sesión terminó.'); }
  if (!r.ok) throw new Error(d.error || 'Ocurrió un error.');
  return d as T;
}
async function bajar(url: string) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) { const d = await r.json().catch(() => ({})); throw new Error(d.error || 'No se pudo descargar.'); }
  const nombre = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? 'respaldo.json';
  return { nombre, blob: await r.blob() };
}
function guardarEnDescargas({ nombre, blob }: { nombre: string; blob: Blob }) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}
async function escribir(dir: Carpeta, nombre: string, blob: Blob) {
  const w = await (await dir.getFileHandle(nombre, { create: true })).createWritable(); await w.write(blob); await w.close();
}
async function existe(dir: Carpeta, nombre: string) { try { await dir.getFileHandle(nombre); return true; } catch { return false; } }
async function cargar(): Promise<Cargado> {
  try { return { ok: true, datos: await api<Datos>('/api/respaldo') }; }
  catch (e) { return { ok: false, error: e instanceof Error ? e.message : 'No se pudo cargar.' }; }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'setiembre', 'octubre', 'noviembre', 'diciembre'];
const nombreMes = (m: string) => { const [a, n] = m.split('-'); return `${MESES[Number(n) - 1] ?? n} ${a}`; };
const fecha = (iso: string) => new Date(iso).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Costa_Rica' });
const tamano = (b: number) => b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const mesActual = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' }).slice(0, 7);

// Bitácora mensual y respaldo completo. Solo admin y docentes con "Respaldo".
export default function RespaldoPage() {
  const [datos, setDatos] = useState<Datos>({ bitacoras: [], descargas: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState('');
  const [mes, setMes] = useState(mesActual());
  const [ocupado, setOcupado] = useState('');
  const [carpeta, setCarpeta] = useState('');
  const [conCarpetas, setConCarpetas] = useState(false);

  function aplicar(r: Cargado) { if (r.ok) setDatos(r.datos); else setError(r.error); setCargando(false); }
  useEffect(() => {
    let vivo = true;
    void cargar().then(r => { if (vivo) aplicar(r); });
    void leerCarpeta().then(c => { if (vivo) { setConCarpetas(typeof (window as ConSelector).showDirectoryPicker === 'function'); if (c) setCarpeta(c.name); } });
    return () => { vivo = false; };
  }, []);

  async function trabajo(etiqueta: string, f: () => Promise<string | void>) {
    setOcupado(etiqueta); setError(''); setAviso('');
    try { const msg = await f(); if (msg) setAviso(msg); aplicar(await cargar()); }
    catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Ocurrió un error.'); }
    finally { setOcupado(''); }
  }
  async function elegirCarpeta(): Promise<Carpeta> {
    const pick = (window as ConSelector).showDirectoryPicker;
    if (!pick) throw new Error('Este navegador no deja guardar en una carpeta. Usa Chrome o Edge en la computadora, o descarga los archivos.');
    const c = await pick({ id: 'respaldo-boletas', mode: 'readwrite' });
    await guardarCarpeta(c); setCarpeta(c.name); return c;
  }
  // Guarda en la carpeta elegida: un respaldo completo nuevo y las bitácoras que todavía no estén ahí.
  function respaldarEnCarpeta() {
    void trabajo('carpeta', async () => {
      let dir = await leerCarpeta();
      if (!dir) dir = await elegirCarpeta();
      if (await dir.queryPermission({ mode: 'readwrite' }) !== 'granted' && await dir.requestPermission({ mode: 'readwrite' }) !== 'granted') {
        throw new Error('El navegador no dio permiso para escribir en la carpeta.');
      }
      const completo = await bajar('/api/respaldo/completo');
      await escribir(await dir.getDirectoryHandle('respaldo-completo', { create: true }), completo.nombre, completo.blob);
      const dirB = await dir.getDirectoryHandle('bitacoras', { create: true });
      let nuevas = 0;
      for (const b of datos.bitacoras) {
        if (await existe(dirB, b.archivo)) continue;
        const f = await bajar(`/api/respaldo/bitacoras/${b.id}`); await escribir(dirB, f.nombre, f.blob); nuevas++;
      }
      return `Guardado en «${dir.name}»: respaldo completo (${completo.nombre}) y ${nuevas} bitácora(s) nueva(s).`;
    });
  }
  function generar() {
    if (!window.confirm(`Se guardará una versión nueva de la bitácora de ${nombreMes(mes)}. Las anteriores se conservan. ¿Seguir?`)) return;
    void trabajo('generar', async () => { await api('/api/respaldo/bitacoras', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mes }) }); return `Bitácora de ${nombreMes(mes)} guardada.`; });
  }

  return <main className="admin-shell"><div className="content-wrap">
    <div className="page-heading"><div><div className="eyebrow">RESPALDO</div><h1>Bitácora mensual y respaldo</h1><p>Guarda en tu propia carpeta una copia de todo lo que hay en la base de datos, cuando quieras.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href="/"><ArrowLeft size={16}/> Volver</Link></div></div>
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}

    {!cargando && datos.ultimo && <div className={datos.ultimo.aviso ? 'aviso-respaldo' : 'aviso-respaldo ok'}>{datos.ultimo.aviso ? <AlertTriangle size={17}/> : <Check size={17}/>}<span>{datos.ultimo.dias === null ? <><strong>Todavía no hay ningún respaldo completo.</strong> Haz el primero con el botón de abajo.</> : datos.ultimo.aviso ? <><strong>El último respaldo completo es de hace {datos.ultimo.dias} días.</strong> Conviene hacer uno al menos cada {datos.ultimo.limite} días.</> : <><strong>Respaldo al día:</strong> el último es de {datos.ultimo.dias === 0 ? 'hoy' : `hace ${datos.ultimo.dias} día(s)`}.</>}</span></div>}
    <div className="panel respaldo-panel"><div className="panel-head"><div><h2>Respaldo en tu carpeta</h2><p>Un clic guarda el <strong>respaldo completo</strong> (todas las tablas del colegio: docentes, secciones, estudiantes, matrículas, boletas con alertas, acciones y contactos, y bitácoras) y las <strong>bitácoras mensuales</strong> que falten. Se crean las subcarpetas <code>respaldo-completo</code> y <code>bitacoras</code>; nada se borra.</p></div></div>
      <div className="respaldo-acciones">
        {conCarpetas ? <>
          <button className="btn primary" disabled={!!ocupado} onClick={respaldarEnCarpeta}><FolderSync size={16}/> {ocupado === 'carpeta' ? 'Guardando…' : 'Respaldar ahora en la carpeta'}</button>
          <button className="btn secondary" disabled={!!ocupado} onClick={() => void trabajo('elegir', async () => { const c = await elegirCarpeta(); return `Carpeta elegida: «${c.name}».`; })}><FolderOpen size={16}/> {carpeta ? 'Cambiar carpeta' : 'Elegir carpeta'}</button>
          <span className="respaldo-carpeta">{carpeta ? <>Carpeta: <strong>{carpeta}</strong></> : 'Todavía no hay carpeta elegida.'}</span>
        </> : <span className="respaldo-carpeta">Este navegador no deja guardar directo en una carpeta (funciona en Chrome o Edge de computadora). Puedes descargar los archivos y moverlos.</span>}
        <button className="btn secondary" disabled={!!ocupado} onClick={() => void trabajo('completo', async () => { guardarEnDescargas(await bajar('/api/respaldo/completo')); return 'Respaldo completo descargado.'; })}><DatabaseBackup size={16}/> {ocupado === 'completo' ? 'Preparando…' : 'Descargar respaldo completo'}</button>
      </div></div>

    <div className="privacy-note"><span className="privacy-dot"/><span><strong>Datos personales:</strong> el respaldo tiene los datos de todos los estudiantes y docentes del colegio. Guárdalo en una carpeta de tu computadora o de tu OneDrive institucional, <strong>nunca dentro de la carpeta del repositorio de GitHub</strong>. Cada respaldo completo que se baja queda anotado abajo (quién y cuándo). <strong>Bitácora automática:</strong> el día 1 de cada mes a las 00:05 se guarda sola la del mes anterior.</span></div>

    <div className="panel directory-panel" style={{ marginTop: 15 }}><div className="toolbar">
      <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>Mes<input type="month" value={mes} max={mesActual()} onChange={e => setMes(e.target.value)}/></label>
      <button className="btn secondary small-btn" disabled={!!ocupado || !mes} onClick={generar}><FileClock size={15}/> {ocupado === 'generar' ? 'Generando…' : 'Generar bitácora del mes'}</button>
      <span className="result-count">{datos.bitacoras.length} bitácora(s)</span></div>
      <div className="table-wrap"><table><thead><tr><th>MES</th><th>BOLETAS</th><th>ORIGEN</th><th>GENERADA</th><th>POR</th><th title="Huella del archivo para comprobar que no cambió">SHA-256</th><th/></tr></thead><tbody>
        {datos.bitacoras.map(b => <tr key={b.id}><td><strong>{nombreMes(b.mes)}</strong></td><td>{b.total}</td>
          <td>{b.origen === 'automatico' ? <span className="status-pill status-green">Automática</span> : <span className="status-pill status-blue">Manual</span>}</td>
          <td>{fecha(b.generado_en)}</td><td>{b.generado_por || '—'}</td><td><code title={b.sha256}>{b.sha256.slice(0, 12)}…</code></td>
          <td><button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void trabajo('b', async () => { guardarEnDescargas(await bajar(`/api/respaldo/bitacoras/${b.id}`)); })}><ArrowDownToLine size={15}/> JSON</button></td></tr>)}
      </tbody></table>{cargando ? <div className="empty-state">Cargando…</div> : !datos.bitacoras.length && <div className="empty-state"><div className="empty-icon"><FileClock size={22}/></div><strong>Todavía no hay bitácoras</strong><span>La primera automática se guarda el 1 de enero con diciembre. Puedes generar una ahora.</span></div>}</div></div>

    <div className="panel directory-panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>Últimos respaldos completos</h2><p>Los bajados desde aquí (JSON) y los semanales cifrados de GitHub. Registro que nadie puede borrar.</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>FECHA</th><th>ORIGEN</th><th>POR</th><th>TAMAÑO</th><th>SHA-256</th></tr></thead><tbody>
        {datos.descargas.map(d => <tr key={d.id}><td>{fecha(d.descargado_en)}</td><td>{d.origen === 'github' ? <span className="status-pill status-green">GitHub semanal</span> : <span className="status-pill status-blue">Web (JSON)</span>}</td><td>{d.origen === 'github' ? 'automático' : d.por || '—'}</td><td>{tamano(d.bytes)}</td><td><code title={d.sha256}>{d.sha256.slice(0, 12)}…</code></td></tr>)}
      </tbody></table>{!cargando && !datos.descargas.length && <div className="empty-state"><strong>Todavía no hay ningún respaldo completo</strong></div>}</div></div>
  </div></main>;
}
