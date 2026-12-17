'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, LogIn, ShieldAlert } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

// Entrada con un solo campo «Correo o cédula» y contraseña. Las cuentas las crea el administrador
// del colegio (no hay registro libre).
// - Correo (tiene @): docente, entra con su correo institucional.
// - Solo números (9 a 12 dígitos): encargado de familia; por dentro su cuenta usa el correo interno
//   <cédula>@familia.boletas-ato.invalid, que nunca recibe correo.
// La cédula se acepta con guiones o espacios (se quitan) y con o sin el cero inicial de las
// cédulas nacionales (se prueba de las dos formas).
// Los campos NO son controlados por React: lo que se escribe antes de que cargue el JavaScript
// (celular lento o mal wifi) no se borra al activarse la página. Se leen con FormData al enviar.
// method="post": si alguien envía antes de que cargue el JavaScript, la contraseña nunca va en la dirección.
export default function LoginForm({ enlaceInvalido }: { enlaceInvalido: boolean }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(enlaceInvalido ? 'El enlace venció o ya se usó. Entra con tu correo o cédula y tu contraseña.' : '');

  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const datos = new FormData(event.currentTarget);
    const texto = String(datos.get('usuario') ?? '').trim();
    const password = String(datos.get('password') ?? '');
    const esCorreo = texto.includes('@');
    const cedula = texto.replace(/[\s-]/g, '');
    if (!esCorreo && !/^[0-9]{8,12}$/.test(cedula)) { setError('Escribe tu correo, o tu cédula solo con números.'); return; }
    setOcupado(true);
    try {
      const supabase = createClient();
      // Cédula: primero tal cual; si no entra y le falta o le sobra el cero inicial, se prueba la otra forma.
      const intentos = esCorreo ? [texto.toLowerCase()]
        : [cedula, cedula.startsWith('0') ? cedula.slice(1) : `0${cedula}`]
            .filter(c => /^[0-9]{9,12}$/.test(c)).map(c => `${c}@familia.boletas-ato.invalid`);
      let ultimo: Error | null = null;
      for (const email of intentos) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (!error) { router.replace(esCorreo ? '/' : '/familia'); router.refresh(); return; }
        ultimo = error;
        if (!/invalid login credentials/i.test(error.message)) break;
      }
      throw ultimo ?? new Error('Datos incorrectos.');
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      setError(/banned/i.test(msg) ? 'Tu cuenta está bloqueada. Habla con el administrador del colegio.'
        : /rate|too many/i.test(msg) ? 'Demasiados intentos. Espera un momento y vuelve a intentar.'
        : esCorreo ? 'Correo o contraseña incorrectos.' : 'Cédula o contraseña incorrectas.');
    } finally { setOcupado(false); }
  }

  return <main className="login-shell">
    <div className="panel login-card">
      <div className="brand login-brand"><div className="brand-mark"><ShieldAlert size={22} /></div><div><strong>SAAT</strong><span>Sistema de Asistencia y Alertas Tempranas</span></div></div>
      <form method="post" onSubmit={entrar}>
        <h1>Entrar</h1>
        <p>Docentes: su correo institucional. Familias: su número de cédula. Use la contraseña que le entregó el colegio.</p>
        <label>Correo o cédula<input required autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} name="usuario" placeholder="nombre.apellido@mep.go.cr o 012340567" /></label>
        <label className="login-gap">Contraseña<input type="password" required autoComplete="current-password" name="password" /></label>
        <button className="btn primary full-btn" type="submit" disabled={ocupado}><LogIn size={16} /> {ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
      {error && <div className="login-error"><AlertTriangle size={15} /> {error}</div>}
      <p className="login-help">¿Olvidó la contraseña? Pida al colegio que le asigne una nueva.</p>
    </div>
  </main>;
}
