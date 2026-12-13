'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, LogIn, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

// Entrada con usuario (correo institucional) y contraseña. Las cuentas las crea el
// administrador del colegio desde /admin; no hay registro libre.
export default function LoginForm({ enlaceInvalido }: { enlaceInvalido: boolean }) {
  const router = useRouter();
  const [correo, setCorreo] = useState('');
  const [password, setPassword] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(enlaceInvalido ? 'El enlace venció o ya se usó. Entra con tu correo y contraseña.' : '');

  async function entrar(event: FormEvent) {
    event.preventDefault();
    setOcupado(true); setError('');
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithPassword({ email: correo.trim().toLowerCase(), password });
      if (error) throw error;
      router.replace('/');
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/banned/i.test(msg) ? 'Tu cuenta está bloqueada. Habla con el administrador del colegio.'
        : /rate|too many/i.test(msg) ? 'Demasiados intentos. Espera un momento y vuelve a intentar.'
        : 'Correo o contraseña incorrectos.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <div className="brand login-brand"><div className="brand-mark"><ShieldAlert size={22} /></div><div><strong>Boletas</strong><span>de alerta temprana</span></div></div>
      <form onSubmit={entrar}>
        <h1>Entrar</h1>
        <p>Usa tu correo institucional y la contraseña que te dio el administrador del colegio.</p>
        <label>Correo<input type="email" required autoFocus autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="nombre.apellido@mep.go.cr" /></label>
        <label className="login-gap">Contraseña<input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}><LogIn size={16} /> {ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
      <p className="login-help">¿Olvidaste la contraseña? Pide al administrador del colegio que te asigne una nueva.</p>
    </div>
  </main>;
}
