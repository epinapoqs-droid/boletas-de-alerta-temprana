import { NextResponse } from 'next/server';
import { errorJson, requireDocente } from '@/lib/session';
import { datosMe } from '@/lib/datos-docente';

export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    return NextResponse.json(await datosMe(s));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
