import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { listarBoletas } from '@/lib/datos-docente';
import { aGuardarBoleta, boletaSchema } from '@/lib/boleta-schema';

// Boletas de las secciones del docente (RLS), sin las marcadas como Eliminada.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await listarBoletas(s));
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
