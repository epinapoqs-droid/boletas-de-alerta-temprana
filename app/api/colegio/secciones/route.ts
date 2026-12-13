import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';

// Todas las secciones activas del colegio (solo id, nombre, nivel y año): sirven de destino al trasladar.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('secciones_del_colegio');
  if (error) return errorJson(error);
  return NextResponse.json(data ?? []);
}
