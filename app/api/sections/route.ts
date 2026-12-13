import { NextResponse } from 'next/server';
import { errorJson, requireDocente, todas } from '@/lib/session';

// Secciones que el docente puede ver (RLS), con cuántos estudiantes vigentes y boletas tiene cada una.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  const { supabase } = s;
  try {
    const [secciones, matriculas, boletas] = await Promise.all([
      todas<{ id: string; nombre: string; id_externo: string; niveles: { nombre: string } | null; anios_lectivos: { anio: number } | null }>((a, b) =>
        supabase.from('secciones').select('id, nombre, id_externo, niveles(nombre, orden), anios_lectivos(anio)').order('id_externo').range(a, b)),
      todas<{ seccion_id: string }>((a, b) => supabase.from('matriculas').select('seccion_id').eq('vigente', true).range(a, b)),
      todas<{ seccion_id: string }>((a, b) => supabase.from('boletas').select('seccion_id').neq('estado', 'Eliminada').range(a, b)),
    ]);
    const cuenta = (filas: { seccion_id: string }[]) => filas.reduce((m, f) => m.set(f.seccion_id, (m.get(f.seccion_id) ?? 0) + 1), new Map<string, number>());
    const est = cuenta(matriculas), bol = cuenta(boletas);
    return NextResponse.json(secciones.map(x => ({
      id: x.id, name: x.nombre, grade: x.niveles?.nombre ?? '', school_year: String(x.anios_lectivos?.anio ?? ''),
      student_count: est.get(x.id) ?? 0, boleta_count: bol.get(x.id) ?? 0,
    })));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
