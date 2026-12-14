import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';

// Historial ATO de un estudiante (consulta oculta). La base revisa el permiso:
// solo el administrador y los docentes con "Historial ATO" marcado reciben datos.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Estudiante no válido.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  if (!s.docente.es_admin && !s.docente.puede_ver_historial_ato) return NextResponse.json({ error: 'No disponible.' }, { status: 403 });
  const { data, error } = await s.supabase.rpc('historial_ato_estudiante', { p_estudiante: id });
  if (error) return errorJson(error);
  return NextResponse.json(data ?? [], { headers: { 'Cache-Control': 'no-store' } });
}
