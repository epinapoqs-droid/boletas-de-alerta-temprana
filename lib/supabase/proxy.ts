// @skill: nextjs-supabase-arranque
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { debeCambiarClave } from '@/lib/clave-inicial';
import { SUPABASE_KEY, SUPABASE_URL } from './env';

const PUBLICAS = ['/login', '/auth'];
// Lo único que se abre mientras la cuenta use una contraseña entregada.
const SIN_CAMBIAR = ['/cuenta', '/api/cuenta/clave', '/login', '/auth/signout'];

// Renueva la sesión en cada petición y manda a /login a quien no la tenga.
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!SUPABASE_URL || !SUPABASE_KEY) return response;

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });

  // No poner código entre createServerClient y getClaims (recomendación de Supabase).
  const { data } = await supabase.auth.getClaims();
  const path = request.nextUrl.pathname;

  if (!data?.claims && !PUBLICAS.some(p => path.startsWith(p))) {
    if (path.startsWith('/api/')) {
      return NextResponse.json({ error: 'Tu sesión terminó. Vuelve a entrar.' }, { status: 401 });
    }
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (debeCambiarClave(data?.claims?.app_metadata) && !SIN_CAMBIAR.includes(path)) {
    const url = request.nextUrl.clone();
    url.pathname = '/cuenta';
    url.search = '';
    const freno = path.startsWith('/api/')
      ? NextResponse.json({ error: 'Primero elige tu propia contraseña en «Mi contraseña».', code: 'CAMBIAR_CLAVE' }, { status: 403 })
      : NextResponse.redirect(url);
    // Si la sesión se renovó en esta petición, sus cookies nuevas no se pueden perder.
    response.cookies.getAll().forEach(c => freno.cookies.set(c));
    return freno;
  }
  return response;
}
