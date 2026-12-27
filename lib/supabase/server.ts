// @skill: nextjs-supabase-arranque
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { SUPABASE_KEY, SUPABASE_URL, assertSupabaseEnv } from './env';

// Cliente para rutas API y componentes de servidor. Usa la sesión del docente (cookies),
// así que todas las consultas pasan por RLS. Nunca usa la clave service_role.
export async function createClient() {
  assertSupabaseEnv();
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un componente de servidor: el proxy ya renueva la sesión.
        }
      },
    },
  });
}
