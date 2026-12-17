import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { listarSecciones } from '@/lib/datos-docente';

// Secciones que el docente puede ver (RLS), con cuántos estudiantes vigentes y boletas tiene cada una.
// Los conteos los hace la base (public.secciones_con_conteos): antes se bajaban todas las filas para contarlas.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await listarSecciones(s));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
