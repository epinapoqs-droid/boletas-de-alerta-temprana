import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';

// Busca estudiantes de todo el colegio para trasladarlos. Devuelve solo nombre, cédula, código y sección:
// los datos de contacto y las boletas siguen visibles solo para los docentes de su sección.
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get('q') ?? '').trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json([]);
  const s = await requireDocente();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('buscar_estudiantes', { p_texto: q });
  if (error) return errorJson(error);
  return NextResponse.json(data ?? []);
}
