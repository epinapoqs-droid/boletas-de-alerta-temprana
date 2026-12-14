import { createHash } from 'node:crypto';
import { NextResponse } from 'next/server';
import { errorJson } from '@/lib/session';
import { requireRespaldo, sinCache } from '@/lib/respaldo';

export const maxDuration = 60;

// Respaldo completo del colegio (todas las tablas) como un archivo JSON.
// La base arma el texto, anota quién lo bajó y su SHA-256; aquí solo se entrega igual.
export async function GET() {
  const s = await requireRespaldo();
  if (s.error) return s.error;
  const { data, error } = await s.supabase.rpc('respaldo_completo');
  if (error) return errorJson(error);
  const texto = String(data ?? '');
  const sha = createHash('sha256').update(texto, 'utf8').digest('hex');
  const sello = new Date().toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' }).slice(0, 16).replace(/[-: ]/g, '');
  return new NextResponse(texto, { headers: { ...sinCache, 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="respaldo-boletas-ATO-${sello}.json"`, 'X-Respaldo-SHA256': sha } });
}
