// @skill: nextjs-supabase-arranque, supabase-funciones-seguras
import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export type Docente = {
  id: string;
  institucion_id: string;
  nombre_completo: string;
  correo: string;
  es_admin: boolean;
  puede_crear_estudiantes: boolean;
  puede_ver_historial_ato: boolean;
  puede_respaldar: boolean;
  instituciones: { nombre: string } | null;
};

export type SesionDocente = { supabase: Awaited<ReturnType<typeof createClient>>; docente: Docente };
type Ok = SesionDocente & { error?: undefined };
type Fallo = { error: NextResponse; supabase?: undefined; docente?: undefined };

// Comprueba la sesión y busca al docente vinculado a ese usuario (RLS solo le deja ver su fila).
export async function requireDocente(): Promise<Ok | Fallo> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const sub = data?.claims?.sub;
  if (!sub) return { error: NextResponse.json({ error: 'Tu sesión terminó. Vuelve a entrar.' }, { status: 401 }) };

  const { data: docente, error } = await supabase
    .from('docentes')
    .select('id, institucion_id, nombre_completo, correo, es_admin, puede_crear_estudiantes, puede_ver_historial_ato, puede_respaldar, instituciones(nombre)')
    .eq('auth_user_id', sub)
    .eq('estado', 'active')
    .maybeSingle();
  if (error) return { error: errorJson(error) };
  if (!docente) {
    return {
      error: NextResponse.json(
        { error: 'Tu correo no está registrado como docente de un colegio. Pide al administrador que te agregue.', code: 'NO_DOCENTE' },
        { status: 403 },
      ),
    };
  }
  return { supabase, docente: docente as unknown as Docente };
}

// Traduce errores de Postgres/PostgREST a respuestas claras para la interfaz.
export function errorJson(error: { code?: string; message?: string } | null, fallback = 'Ocurrió un error con la base de datos.') {
  const code = error?.code ?? '';
  // P0001 = mensaje propio de las funciones de la base (ya está en español y es para el usuario).
  if (code === 'P0001') return NextResponse.json({ error: error?.message || 'Revisa los datos.' }, { status: 400 });
  if (code === '42501' && error?.message && /docente|permiso/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 403 });
  if (code === '42501') return NextResponse.json({ error: 'No tienes permiso para hacer eso con esta sección o estudiante.' }, { status: 403 });
  if (code === 'P0002' && error?.message && !/^query returned/i.test(error.message)) return NextResponse.json({ error: error.message }, { status: 404 });
  if (code === 'P0002' || code === 'PGRST116') return NextResponse.json({ error: 'No encontré ese registro o no tienes acceso.' }, { status: 404 });
  if (code === '23503') return NextResponse.json({ error: 'Hay un dato que no existe (estudiante, sección o alerta).' }, { status: 400 });
  if (code === '23514' || code === '22P02' || code === '22007' || code === '22008') return NextResponse.json({ error: 'Revisa el formato de los datos.' }, { status: 400 });
  console.error('[supabase]', error);
  return NextResponse.json({ error: fallback }, { status: 500 });
}

// PostgREST devuelve como máximo 1000 filas por consulta: esto pide en páginas.
// T es la forma real de cada fila (las relaciones muchos-a-uno llegan como objeto, no como lista).
export async function todas<T>(pagina: (desde: number, hasta: number) => PromiseLike<{ data: unknown[] | null; error: { code?: string; message?: string } | null }>) {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pagina(desde, desde + 999);
    if (error) throw error;
    filas.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return filas;
  }
}

export const fecha = (v: string | null | undefined) => v ?? '';
