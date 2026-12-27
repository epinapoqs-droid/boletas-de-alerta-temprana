// @skill: nextjs-supabase-arranque
import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { datosMe, listarBoletas, listarEstudiantes, listarSecciones, seccionesColegio, seccionesElegibles } from '@/lib/datos-docente';

// Todo lo que muestra la pantalla de inicio en UNA llamada: una sola comprobación de sesión y de docente,
// y las consultas en paralelo. Antes eran 6 llamadas (/api/me y luego 5 más), cada una comprobando la
// sesión y buscando al docente otra vez (plan de rendimiento, etapa 4, 17/12/2026).
// Las rutas sueltas siguen existiendo para las demás pantallas y para recargar una sola parte.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    const [me, sections, students, boletas, colegio, elegibles] = await Promise.all([
      datosMe(s), listarSecciones(s), listarEstudiantes(s), listarBoletas(s), seccionesColegio(s), seccionesElegibles(s),
    ]);
    return NextResponse.json({ me, sections, students, boletas, colegio, elegibles });
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
