import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { seccionesColegio } from '@/lib/datos-docente';

// Todas las secciones activas del colegio (solo id, nombre, nivel y año): sirven de destino al trasladar.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await seccionesColegio(s));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
