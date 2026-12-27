// @skill: historial-que-no-se-pisa
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson } from '@/lib/session';
import { requireRespaldo } from '@/lib/respaldo';

const schema = z.object({ mes: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Elige un mes.') });

// Genera (guarda) la bitácora de un mes. Cada generación queda como una versión nueva; ninguna se pisa.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Mes no válido.' }, { status: 400 });
  const s = await requireRespaldo();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('generar_bitacora_ato', { p_mes: `${parsed.data.mes}-01` });
  if (error) return errorJson(error);
  return NextResponse.json({ id: data }, { status: 201 });
}
