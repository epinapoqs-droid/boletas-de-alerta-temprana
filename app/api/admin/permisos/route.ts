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
  tipo_personal: z.enum(['docente', 'administrativo', 'apoyo']).optional(),
}).refine(p => p.puede_crear_estudiantes !== undefined || p.puede_ver_historial_ato !== undefined || p.puede_respaldar !== undefined || p.es_auxiliar !== undefined || p.tipo_personal !== undefined, 'Indica qué permiso cambiar.');

// Marca o desmarca las casillas de permiso de un docente ("Crea estudiantes", "Historial ATO", "Respaldo", "Auxiliar", "Administrativo" y "Apoyo").
// Auxiliar: lleva la asistencia del colegio (ve toda, justifica, cambia el período) y crea cuentas de encargados.
// Se guarda con la sesión del admin (RLS): solo puede cambiar docentes de su propio colegio.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  const { docente_id, ...cambios } = parsed.data;
  // Administrativo (panel de soporte, sin clases): también es auxiliar, para ver listas y crear cuentas de familias.
  if (cambios.tipo_personal === 'administrativo') cambios.es_auxiliar = true;
  // Docente de apoyo: solo ve y descarga (/apoyo). Se le quitan los permisos que cambian datos; la base no los combina.
  if (cambios.tipo_personal === 'apoyo') Object.assign(cambios, { es_auxiliar: false, puede_crear_estudiantes: false, puede_respaldar: false });
  const { data, error } = await s.supabase.from('docentes')
    .update(cambios)
    .eq('id', docente_id).eq('institucion_id', s.docente.institucion_id)
    .select('id');
  if (error?.code === '23514') return NextResponse.json({ error: 'Es docente de apoyo: solo ve y descarga. Quítale «Apoyo» antes de darle otro permiso.' }, { status: 400 });
  if (error) return errorJson(error);
  if (!data?.length) return NextResponse.json({ error: 'Ese docente no es de tu colegio.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
