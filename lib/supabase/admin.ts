import { createClient } from '@supabase/supabase-js';
import { SUPABASE_URL } from './env';

// Cliente con la clave SECRETA de Supabase. Solo se usa en rutas /api/admin/* del servidor,
// después de comprobar que quien llama es administrador de su colegio.
// SUPABASE_SECRET_KEY NO lleva NEXT_PUBLIC_: Next.js nunca la manda al navegador.
// La pega el usuario en Vercel (Settings → Environment Variables, tipo Sensitive); nunca va al repo.
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY ?? '';
  if (!SUPABASE_URL || !key) {
    throw new Error('Falta SUPABASE_SECRET_KEY en el servidor (Vercel → Settings → Environment Variables).');
  }
  return createClient(SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
