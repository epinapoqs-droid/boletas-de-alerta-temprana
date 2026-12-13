'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, KeyRound } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

// "Mi contraseña": cualquier docente cambia la suya (la del patrón se puede adivinar).
export default function CuentaPage() {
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
      const { error } = await createClient().auth.updateUser({ password: nueva });
      if (error) throw error;
      setListo(true); setNueva(''); setRepetir('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/different|same/i.test(msg) ? 'La nueva contraseña debe ser distinta de la actual.' : 'No se pudo cambiar la contraseña. Vuelve a entrar e intenta de nuevo.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <form onSubmit={guardar}>
        <h1><KeyRound size={20} /> Mi contraseña</h1>
        <p>Elige una contraseña que solo tú conozcas. No uses tu nombre ni el patrón que te dieron.</p>
        <label>Nueva contraseña<input type="password" required autoComplete="new-password" minLength={8} value={nueva} onChange={e => setNueva(e.target.value)} /></label>
        <label className="login-gap">Repetir la contraseña<input type="password" required autoComplete="new-password" minLength={8} value={repetir} onChange={e => setRepetir(e.target.value)} /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar contraseña'}</button>
      </form>
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
      {listo && <div className="login-ok"><Check size={15} /> Contraseña cambiada.</div>}
      <Link className="text-button login-back" href="/"><ArrowLeft size={14} /> Volver a la app</Link>
    </div>
  </main>;
}
