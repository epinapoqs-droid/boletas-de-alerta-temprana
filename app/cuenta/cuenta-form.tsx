'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, KeyRound, LogOut } from 'lucide-react';

// «Mi contraseña»: cada docente o familia cambia la suya. Con «obligatoria», todavía usa la que le
// entregaron: el servidor no abre nada más hasta que elija una propia.
export default function CuentaForm({ obligatoria }: { obligatoria: boolean }) {
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);

  async function guardar(event: FormEvent) {
    event.preventDefault();
    setError(''); setListo(false);
    if (nueva.length < 8) { setError('Usa al menos 8 caracteres.'); return; }
    if (nueva !== repetir) { setError('Las dos contraseñas no coinciden.'); return; }
    setOcupado(true);
    try {
      const r = await fetch('/api/cuenta/clave', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nueva }) });
      const d = await r.json().catch(() => ({})) as { error?: string };
      if (!r.ok) throw new Error(d.error || 'No se pudo cambiar la contraseña. Vuelve a entrar e intenta de nuevo.');
      // Carga completa: la sesión se renovó en el servidor. El inicio manda a cada quien a su portal.
      if (obligatoria) { window.location.assign('/'); return; }
      setListo(true); setNueva(''); setRepetir('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <form onSubmit={guardar}>
        <h1><KeyRound size={20} /> {obligatoria ? 'Elige tu contraseña' : 'Mi contraseña'}</h1>
        <p>{obligatoria ? 'La que te entregaron sirve solo para entrar la primera vez. Elige una que solo tú conozcas para seguir.' : 'Elige una contraseña que solo tú conozcas. No uses tu nombre.'}</p>
        <label>Nueva contraseña<input type="password" required autoComplete="new-password" minLength={8} value={nueva} onChange={e => setNueva(e.target.value)} /></label>
        <label className="login-gap">Repetir la contraseña<input type="password" required autoComplete="new-password" minLength={8} value={repetir} onChange={e => setRepetir(e.target.value)} /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
      {listo && <div className="login-ok"><Check size={15} /> Contraseña cambiada.</div>}
      {obligatoria
        ? <form action="/auth/signout" method="post"><button className="text-button login-back" type="submit"><LogOut size={14} /> Salir</button></form>
        : <Link className="text-button login-back" href="/"><ArrowLeft size={14} /> Volver a la app</Link>}
    </div>
  </main>;
}
