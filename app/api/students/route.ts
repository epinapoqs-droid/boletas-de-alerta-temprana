import { NextResponse } from 'next/server';
import { errorJson, requireDocente, todas } from '@/lib/session';
import { ESTUDIANTE_COLUMNAS, aStudent, type EstudianteFila } from '@/lib/student-fields';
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
