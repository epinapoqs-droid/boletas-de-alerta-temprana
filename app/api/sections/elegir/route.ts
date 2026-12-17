import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';
import { seccionesElegibles } from '@/lib/datos-docente';

// GET: todas las secciones del colegio para que el docente marque las suyas (nombre, nivel, guía,
// cuántos estudiantes; ningún dato de estudiantes). POST: marca o desmarca una sección.
export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await seccionesElegibles(s));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}

const schema = z.object({ seccion_id: z.uuid('Sección no válida.'), elegir: z.boolean() });

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Datos no válidos.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const { error } = await s.supabase.rpc('elegir_seccion', { p_seccion: parsed.data.seccion_id, p_elegir: parsed.data.elegir });
  if (error) return errorJson(error);
  return NextResponse.json({ success: true });
}
