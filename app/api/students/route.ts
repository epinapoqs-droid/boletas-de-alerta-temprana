import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { listarEstudiantes } from '@/lib/datos-docente';
import { nuevoEstudianteSchema } from '@/lib/student-fields';

// Estudiantes con matrícula vigente en las secciones que el docente puede ver (RLS).
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await listarEstudiantes(s));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}

// Crea un estudiante nuevo y lo matricula en la sección elegida. La base revisa el permiso
// (administrador o casilla "Crea estudiantes") y que la cédula no exista ya en el colegio.
export async function POST(request: Request) {
  const parsed = nuevoEstudianteSchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('crear_estudiante', { p: parsed.data });
  if (error) return errorJson(error);
  return NextResponse.json({ id: data }, { status: 201 });
}
