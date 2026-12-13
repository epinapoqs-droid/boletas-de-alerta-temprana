import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';
import { aGuardarBoleta, boletaSchema } from '@/lib/boleta-schema';
import { leerBoleta } from '@/lib/boleta-detalle';

const idValido = (id: string) => z.uuid().safeParse(id).success;
const noValida = () => NextResponse.json({ error: 'Boleta no válida.' }, { status: 400 });

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!idValido(id)) return noValida();
  const s = await requireDocente();
  if (s.error) return s.error;
  const { boleta, error } = await leerBoleta(s.supabase, id);
  if (error) return errorJson(error);
  if (!boleta) return NextResponse.json({ error: 'No encontré esa boleta.' }, { status: 404 });
  return NextResponse.json(boleta);
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!idValido(id)) return noValida();
  const parsed = boletaSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos de la boleta.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const { error } = await s.supabase.rpc('guardar_boleta', { p_id: id, p: aGuardarBoleta(parsed.data) });
  if (error) return errorJson(error, 'No se pudo actualizar la boleta.');
  return NextResponse.json({ id, success: true });
}

// "Eliminar" no borra: marca la boleta como Eliminada (queda el historial).
// Borrar de verdad es solo del administrador, desde el panel de Supabase.
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!idValido(id)) return noValida();
  const s = await requireDocente();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.from('boletas').update({ estado: 'Eliminada' }).eq('id', id).select('id');
  if (error) return errorJson(error);
  if (!data?.length) return NextResponse.json({ error: 'No encontré esa boleta.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
