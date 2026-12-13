import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';
import { errorJson } from '@/lib/session';

const schema = z.object({ docente_id: z.uuid(), puede_crear_estudiantes: z.boolean() });

// Marca o desmarca la casilla "Crea estudiantes" de un docente. Se guarda con la sesión del admin (RLS):
// solo puede cambiar docentes de su propio colegio.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.from('docentes')
    .update({ puede_crear_estudiantes: parsed.data.puede_crear_estudiantes })
    .eq('id', parsed.data.docente_id).eq('institucion_id', s.docente.institucion_id)
    .select('id');
  if (error) return errorJson(error);
  if (!data?.length) return NextResponse.json({ error: 'Ese docente no es de tu colegio.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
