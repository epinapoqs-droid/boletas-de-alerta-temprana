// @skill: traslados-con-historial
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';

const schema = z.object({
  estudiante_id: z.uuid('Estudiante no válido.'),
  seccion_id: z.uuid('Elige la sección nueva.'),
  motivo: z.string().trim().max(300).default(''),
});

// Mueve a un estudiante a otra sección. Solo auxiliares y administración (lo comprueba la base); la base cierra
// la matrícula vieja, abre la nueva, guarda quién lo hizo y pasa sus boletas abiertas a la sección nueva.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const { estudiante_id, seccion_id, motivo } = parsed.data;
  const { data, error } = await s.supabase.rpc('trasladar_estudiante', { p_estudiante: estudiante_id, p_seccion: seccion_id, p_motivo: motivo });
  if (error) return errorJson(error);
  return NextResponse.json({ matricula_id: data });
}
