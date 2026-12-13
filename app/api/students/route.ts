import { NextResponse } from 'next/server';
import { errorJson, requireDocente, todas } from '@/lib/session';
import { ESTUDIANTE_COLUMNAS, aStudent, nuevoEstudianteSchema, type EstudianteFila } from '@/lib/student-fields';
import { SECCION_EMBEBIDA, datosSeccion, type SeccionEmbebida } from '@/lib/secciones';

// Estudiantes con matrícula vigente en las secciones que el docente puede ver (RLS).
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    const filas = await todas<{ estudiantes: EstudianteFila | null; secciones: SeccionEmbebida }>((a, b) =>
      s.supabase.from('matriculas').select(`estudiantes(${ESTUDIANTE_COLUMNAS}), ${SECCION_EMBEBIDA}`).eq('vigente', true).range(a, b));
    const lista = filas
      .filter(f => f.estudiantes)
      .map(f => ({ ...aStudent(f.estudiantes as EstudianteFila), ...datosSeccion(f.secciones) }))
      .sort((x, y) => `${x.first_surname} ${x.second_surname} ${x.first_name}`.localeCompare(`${y.first_surname} ${y.second_surname} ${y.first_name}`, 'es'));
    return NextResponse.json(lista);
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
