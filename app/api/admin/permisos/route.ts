import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { errorJson } from '@/lib/session';

const schema = z.object({
  docente_id: z.uuid(),
  puede_crear_estudiantes: z.boolean().optional(),
  puede_ver_historial_ato: z.boolean().optional(),
  puede_respaldar: z.boolean().optional(),
  es_auxiliar: z.boolean().optional(),
}).refine(p => p.puede_crear_estudiantes !== undefined || p.puede_ver_historial_ato !== undefined || p.puede_respaldar !== undefined || p.es_auxiliar !== undefined, 'Indica qué permiso cambiar.');

// Marca o desmarca las casillas de permiso de un docente ("Crea estudiantes", "Historial ATO", "Respaldo" y "Auxiliar").
// Auxiliar: lleva la asistencia del colegio (ve toda, justifica, cambia el período) y crea cuentas de encargados.
// Se guarda con la sesión del admin (RLS): solo puede cambiar docentes de su propio colegio.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  const { docente_id, ...cambios } = parsed.data;
  const { data, error } = await s.supabase.from('docentes')
    .update(cambios)
    .eq('id', docente_id).eq('institucion_id', s.docente.institucion_id)
    .select('id');
  if (error) return errorJson(error);
  if (!data?.length) return NextResponse.json({ error: 'Ese docente no es de tu colegio.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
