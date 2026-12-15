'use client';

import { useEffect, useRef, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';

// Sección "ESTADO DE SUPABASE" del panel de administración.
// Solo se muestra al administrador (es_admin, según /api/me). Ocultarla es solo comodidad:
// la protección real es la ruta /api/admin/estado-supabase, que responde 403 a quien no es admin.
// Guarda la última comprobación (fecha, estado y ms) en este navegador; no escribe nada en Supabase.

type Tabla = { tabla: string; ok: boolean; filas: number | null; ms: number; nota: string };
type Respuesta = { ok: boolean; ms_servidor: number; comprobado_en: string; tablas: Tabla[]; operacion: string };
type Ultima = { fecha: string; estado: 'ok' | 'error'; ms: number };
const CLAVE = 'boletas.estadoSupabase.ultima';
const fecha = (iso: string) => new Date(iso).toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'medium' });

function leerUltima(): Ultima | null {
  try { const v = localStorage.getItem(CLAVE); return v ? (JSON.parse(v) as Ultima) : null; } catch { return null; }
}

export default function EstadoSupabase() {
  const [esAdmin, setEsAdmin] = useState(false);
  const [estado, setEstado] = useState<'inicio' | 'comprobando' | 'ok' | 'error'>('inicio');
  const [res, setRes] = useState<Respuesta | null>(null);
  const [msTotal, setMsTotal] = useState(0);
  const [error, setError] = useState('');
  const [ultima, setUltima] = useState<Ultima | null>(null);

  useEffect(() => {
    let vivo = true;
    void fetch('/api/me').then(r => (r.ok ? r.json() : null)).then(d => {
      if (!vivo) return;
      setEsAdmin(!!d?.es_admin); setUltima(leerUltima());
      // Atajo de la app instalada («Comprobar Supabase»): /admin#estado-supabase abre esta sección y comprueba una vez.
      if (d?.es_admin && window.location.hash === '#estado-supabase') {
        setTimeout(() => { document.getElementById('estado-supabase')?.scrollIntoView({ block: 'start' }); void comprobarRef.current(); }, 50);
      }
    }).catch(() => {});
    return () => { vivo = false; };
  }, []);

  const comprobarRef = useRef<() => Promise<void>>(async () => {});
  useEffect(() => { comprobarRef.current = comprobar; });
  async function comprobar() {
    if (estado === 'comprobando') return;
    setEstado('comprobando'); setError(''); setRes(null);
    const control = new AbortController();
    const espera = setTimeout(() => control.abort(), 15000);
    const t0 = performance.now();
    let fin: Ultima;
    try {
      const r = await fetch('/api/admin/estado-supabase', { cache: 'no-store', signal: control.signal });
      const ms = Math.round(performance.now() - t0);
      setMsTotal(ms);
      if (r.status === 401) throw new Error('La sesión venció. Vuelve a entrar.');
      if (r.status === 403) throw new Error('Solo el administrador puede comprobar la conexión.');
      const d = await r.json().catch(() => null) as Respuesta | { error?: string } | null;
      if (!r.ok || !d || !('tablas' in d)) throw new Error((d && 'error' in d && d.error) || `El servidor respondió ${r.status}.`);
      setRes(d);
      setEstado(d.ok ? 'ok' : 'error');
      if (!d.ok) setError(d.tablas.filter(t => !t.ok).map(t => `${t.tabla}: ${t.nota}`).join(' · '));
      fin = { fecha: d.comprobado_en, estado: d.ok ? 'ok' : 'error', ms };
    } catch (e) {
      const ms = Math.round(performance.now() - t0);
      setMsTotal(ms);
      const msg = e instanceof DOMException && e.name === 'AbortError' ? 'Supabase no respondió en 15 segundos.'
        : e instanceof TypeError ? 'Sin conexión a internet o el servidor no está disponible.'
        : e instanceof Error ? e.message : 'Error desconocido.';
      setError(msg); setEstado('error');
      fin = { fecha: new Date().toISOString(), estado: 'error', ms };
    } finally {
      clearTimeout(espera);
    }
    setUltima(fin);
    try { localStorage.setItem(CLAVE, JSON.stringify(fin)); } catch { /* sin almacenamiento local: no pasa nada */ }
  }

  if (!esAdmin) return null;
  const clase = estado === 'comprobando' ? 'supa-amarillo' : estado === 'ok' ? 'supa-verde' : estado === 'error' ? 'supa-rojo' : '';
  return <div className="panel supa-panel" id="estado-supabase">
    <div className="panel-head"><div><h2>ESTADO DE SUPABASE</h2><p>Comprueba la conexión con consultas de solo lectura sobre tablas existentes.</p></div>
      <button className="btn primary supa-btn" onClick={() => void comprobar()} disabled={estado === 'comprobando'} aria-busy={estado === 'comprobando'}>
        {estado === 'comprobando' ? <Loader2 size={16} className="supa-gira"/> : <Activity size={16}/>} COMPROBAR CONEXIÓN SUPABASE
      </button></div>
    <div className={`supa-estado ${clase}`} role="status" aria-live="polite">
      {estado === 'inicio' && <span>{ultima ? <>Última comprobación: <strong>{fecha(ultima.fecha)}</strong> · {ultima.estado === 'ok' ? 'correcta' : 'fallida'} · {ultima.ms} ms</> : 'Todavía no se ha comprobado desde este navegador.'}</span>}
      {estado === 'comprobando' && <span><Loader2 size={15} className="supa-gira"/> Comprobando conexión...</span>}
      {estado === 'ok' && res && <span><CheckCircle2 size={15}/> <strong>ESTADO: CONEXIÓN CORRECTA</strong> | Supabase: Disponible | Consultas: Ejecutadas correctamente | Operación: {res.operacion} | Tiempo de respuesta: {msTotal} ms | Última comprobación: {fecha(res.comprobado_en)}</span>}
      {estado === 'error' && <span><AlertTriangle size={15}/> <strong>ESTADO: NO SE PUDO CONECTAR</strong> | {error || 'Error desconocido.'} | Tiempo: {msTotal} ms{ultima ? ` | ${fecha(ultima.fecha)}` : ''}</span>}
    </div>
    {res && <div className="table-wrap"><table><thead><tr><th>TABLA</th><th>RESULTADO</th><th>FILAS VISIBLES</th><th>TIEMPO</th></tr></thead><tbody>
      {res.tablas.map(t => <tr key={t.tabla}><td><code>{t.tabla}</code></td><td><span className={`status-pill ${t.ok ? 'status-green' : 'status-red'}`}>{t.nota}</span></td><td>{t.filas ?? '—'}</td><td>{t.ms} ms</td></tr>)}
    </tbody></table></div>}
    <p className="supa-aviso">Esta comprobación genera actividad de lectura y verifica la disponibilidad. No garantiza evitar la pausa automática del plan gratuito de Supabase.</p>
  </div>;
}
