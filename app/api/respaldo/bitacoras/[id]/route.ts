import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson } from '@/lib/session';
import { nombreBitacora, requireRespaldo, sinCache } from '@/lib/respaldo';

// Descarga el JSON de una bitácora tal como se guardó: su SHA-256 coincide con el del panel.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Bitácora no válida.' }, { status: 400 });
  const s = await requireRespaldo();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.from('bitacoras_ato').select('mes, origen, generado_en, contenido::text').eq('id', id).maybeSingle();
  if (error) return errorJson(error);
  if (!data) return NextResponse.json({ error: 'No encontré esa bitácora.' }, { status: 404 });
  const f = data as unknown as { mes: string; origen: string; generado_en: string; contenido: string };
  return new NextResponse(f.contenido, { headers: { ...sinCache, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="${nombreBitacora(f.mes, f.origen, f.generado_en)}"` } });
}
