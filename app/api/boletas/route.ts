import { NextResponse } from 'next/server';
import { errorJson, requireDocente, todas } from '@/lib/session';
import { aGuardarBoleta, boletaSchema } from '@/lib/boleta-schema';
import { SECCION_EMBEBIDA, datosSeccion, type SeccionEmbebida } from '@/lib/secciones';

type Fila = {
  id: string; fecha_registro: string; estado: string; observaciones: string; estudiante_id: string;
  estudiantes: { nombre: string; apellido1: string; apellido2: string; id_externo: string } | null;
  secciones: SeccionEmbebida; boleta_alertas: { count: number }[];
};

// Boletas de las secciones del docente (RLS), sin las marcadas como Eliminada.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    const filas = await todas<Fila>((a, b) => s.supabase.from('boletas')
      .select(`id, fecha_registro, estado, observaciones, estudiante_id, estudiantes(nombre, apellido1, apellido2, id_externo), ${SECCION_EMBEBIDA}, boleta_alertas(count)`)
      .neq('estado', 'Eliminada')
      .order('fecha_registro', { ascending: false })
      .order('creado_en', { ascending: false })
      .range(a, b));
    return NextResponse.json(filas.map(b => ({
      id: b.id, registration_date: b.fecha_registro, status: b.estado, observations: b.observaciones,
      student_id: b.estudiante_id, first_name: b.estudiantes?.nombre ?? '', first_surname: b.estudiantes?.apellido1 ?? '',
      second_surname: b.estudiantes?.apellido2 ?? '', student_number: b.estudiantes?.id_externo ?? '',
      ...datosSeccion(b.secciones), alert_count: b.boleta_alertas?.[0]?.count ?? 0,
    })));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}

export async function POST(request: Request) {
  const parsed = boletaSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos de la boleta.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('guardar_boleta', { p_id: null, p: aGuardarBoleta(parsed.data) });
  if (error) return errorJson(error, 'No se pudo guardar la boleta.');
  return NextResponse.json({ id: data, success: true }, { status: 201 });
}
