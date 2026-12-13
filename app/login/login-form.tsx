'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Mail, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

// Inicio de sesión sin contraseña: el docente escribe su correo y recibe un código
// (y un enlace). Con cualquiera de los dos entra. Si su correo no está en `docentes`,
// entra pero no ve datos y la app le avisa.
export default function LoginForm({ enlaceInvalido }: { enlaceInvalido: boolean }) {
  const router = useRouter();
  const [paso, setPaso] = useState<'correo' | 'codigo'>('correo');
  const [correo, setCorreo] = useState('');
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(enlaceInvalido ? 'El enlace venció o ya se usó. Pide un código nuevo.' : '');
  const [aviso, setAviso] = useState('');

  async function enviarCodigo(event: FormEvent) {
    event.preventDefault();
    setOcupado(true); setError(''); setAviso('');
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email: correo.trim().toLowerCase(),
        options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
      });
      if (error) throw error;
      setPaso('codigo');
      setAviso(`Te enviamos un correo a ${correo.trim()}. Escribe el código o abre el enlace en este mismo navegador.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/rate|limit|seconds/i.test(msg) ? 'Se enviaron demasiados correos. Espera un momento y vuelve a intentar.' : 'No se pudo enviar el correo. Revisa la dirección e intenta de nuevo.');
    } finally { setOcupado(false); }
  }

  async function verificar(event: FormEvent) {
    event.preventDefault();
    setOcupado(true); setError('');
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.verifyOtp({ email: correo.trim().toLowerCase(), token: codigo.trim(), type: 'email' });
      if (error) throw error;
      router.replace('/');
      router.refresh();
    } catch {
      setError('El código no es válido o ya venció.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <div className="brand login-brand"><div className="brand-mark"><ShieldAlert size={22} /></div><div><strong>Boletas</strong><span>de alerta temprana</span></div></div>
      {paso === 'correo' ? <form onSubmit={enviarCodigo}>
        <h1>Entrar</h1>
        <p>Escribe el correo con el que el colegio te registró como docente. Te enviaremos un código para entrar, sin contraseña.</p>
        <label>Correo<input type="email" required autoFocus autoComplete="email" value={correo} onChange={e => setCorreo(e.target.value)} placeholder="nombre@mep.go.cr" /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}><Mail size={16} /> {ocupado ? 'Enviando…' : 'Enviarme el código'}</button>
      </form> : <form onSubmit={verificar}>
        <h1>Revisa tu correo</h1>
        {aviso && <p>{aviso}</p>}
        <label>Código<input inputMode="numeric" autoComplete="one-time-code" required autoFocus pattern="[0-9]{6,10}" maxLength={10} value={codigo} onChange={e => setCodigo(e.target.value.replace(/\D/g, ''))} placeholder="123456" /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}>{ocupado ? 'Verificando…' : 'Entrar'}</button>
        <button type="button" className="text-button login-back" onClick={() => { setPaso('correo'); setCodigo(''); setError(''); }}><ArrowLeft size={14} /> Usar otro correo o pedir otro código</button>
      </form>}
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
    </div>
  </main>;
}
