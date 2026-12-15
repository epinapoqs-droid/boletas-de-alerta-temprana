'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, LogIn, ShieldAlert, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

// Entrada con usuario (correo institucional) y contraseña. Las cuentas las crea el
// administrador del colegio desde /admin; no hay registro libre.
// Pestaña «Familia»: el encargado entra con su cédula (solo números); por dentro su cuenta usa
// el correo interno <cédula>@familia.boletas-ato.invalid, que nunca recibe correo.
export default function LoginForm({ enlaceInvalido }: { enlaceInvalido: boolean }) {
  const router = useRouter();
  const [modo, setModo] = useState<'docente' | 'familia'>('docente');
  const [correo, setCorreo] = useState('');
  const [cedula, setCedula] = useState('');
  const [password, setPassword] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(enlaceInvalido ? 'El enlace venció o ya se usó. Entra con tu correo y contraseña.' : '');

  async function entrar(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (modo === 'familia' && !/^[0-9]{9,12}$/.test(cedula)) { setError('Escribe la cédula solo con números, sin guiones ni espacios.'); return; }
    setOcupado(true);
    try {
      const supabase = createClient();
      const email = modo === 'familia' ? `${cedula}@familia.boletas-ato.invalid` : correo.trim().toLowerCase();
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.replace(modo === 'familia' ? '/familia' : '/');
      router.refresh();
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/banned/i.test(msg) ? 'Tu cuenta está bloqueada. Habla con el administrador del colegio.'
        : /rate|too many/i.test(msg) ? 'Demasiados intentos. Espera un momento y vuelve a intentar.'
        : modo === 'familia' ? 'Cédula o contraseña incorrectas.' : 'Correo o contraseña incorrectos.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <div className="brand login-brand"><div className="brand-mark"><ShieldAlert size={22} /></div><div><strong>Boletas</strong><span>de alerta temprana</span></div></div>
      <form onSubmit={entrar}>
        <div className="login-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={modo === 'docente'} className={modo === 'docente' ? 'active' : ''} onClick={() => { setModo('docente'); setError(''); }}><ShieldAlert size={15} /> Docente</button>
          <button type="button" role="tab" aria-selected={modo === 'familia'} className={modo === 'familia' ? 'active' : ''} onClick={() => { setModo('familia'); setError(''); }}><Users size={15} /> Familia</button>
        </div>
        <h1>Entrar</h1>
        {modo === 'docente' ? <>
          <p>Usa tu correo institucional y la contraseña que te dio el administrador del colegio.</p>
          <label>Correo<input type="email" required autoFocus autoComplete="username" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="nombre.apellido@mep.go.cr" /></label>
        </> : <>
          <p>Encargados de familia: usa tu cédula y la contraseña que te entregó el colegio.</p>
          <label>Cédula<input required autoFocus inputMode="numeric" autoComplete="username" maxLength={12} value={cedula} onChange={e => setCedula(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Solo números, con los ceros" /></label>
        </>}
        <label className="login-gap">Contraseña<input type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}><LogIn size={16} /> {ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
      <p className="login-help">¿Olvidaste la contraseña? {modo === 'familia' ? 'Pide al colegio que te asigne una nueva.' : 'Pide al administrador del colegio que te asigne una nueva.'}</p>
    </div>
  </main>;
}
