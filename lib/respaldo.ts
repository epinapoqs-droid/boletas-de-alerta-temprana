import { NextResponse } from 'next/server';
import { requireDocente } from '@/lib/session';

// Bitácora mensual y respaldo completo: solo el administrador y los docentes con "Respaldo".
// La base lo vuelve a revisar (RLS y funciones private), esto solo da un mensaje claro.
export async function requireRespaldo() {
  const s = await requireDocente();
  if (s.error) return { error: s.error } as const;
  if (!s.docente.es_admin && !s.docente.puede_respaldar) {
    return { error: NextResponse.json({ error: 'No tienes permiso para la bitácora y el respaldo. Pídeselo al administrador.' }, { status: 403 }) } as const;
  }
  return s;
}

// Nombre del archivo de una bitácora: bitacora-ATO-2026-12-automatico-202701010005.json
export function nombreBitacora(mes: string, origen: string, generadoEn: string) {
  const local = new Date(generadoEn).toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' }); // 2027-01-01 00:05:00
  const sello = local.slice(0, 16).replace(/[-: ]/g, '');
  return `bitacora-ATO-${String(mes).slice(0, 7)}-${origen}-${sello}.json`;
}

export const sinCache = { 'Cache-Control': 'no-store' };

// Días desde el último respaldo completo descargado (null si nunca se ha bajado uno).
export const DIAS_AVISO_RESPALDO = 7;
export function diasDesde(iso: string | null | undefined) {
  if (!iso) return null;
  return Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
}
