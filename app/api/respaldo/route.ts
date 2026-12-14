import { NextResponse } from 'next/server';
import { errorJson } from '@/lib/session';
import { diasDesde, DIAS_AVISO_RESPALDO, nombreBitacora, requireRespaldo, sinCache } from '@/lib/respaldo';

// Lista de bitácoras guardadas (sin su contenido) y últimas descargas del respaldo completo.
export async function GET() {
  const s = await requireRespaldo();
  if (s.error) return s.error;
  const inst = s.docente.institucion_id;
  const [b, d] = await Promise.all([
    s.supabase.from('bitacoras_ato').select('id, mes, origen, generado_en, total_boletas, sha256, docentes(nombre_completo)')
      .eq('institucion_id', inst).order('mes', { ascending: false }).order('generado_en', { ascending: false }).limit(500),
    s.supabase.from('respaldos_descargas').select('id, descargado_en, bytes, sha256, origen, docentes(nombre_completo)')
      .eq('institucion_id', inst).order('descargado_en', { ascending: false }).limit(20),
  ]);
  if (b.error) return errorJson(b.error);
  if (d.error) return errorJson(d.error);
  const dias = diasDesde(d.data?.[0]?.descargado_en);
  const quien = (x: unknown) => (x as { nombre_completo: string } | null)?.nombre_completo ?? '';
  return NextResponse.json({
    bitacoras: (b.data ?? []).map(x => ({ id: x.id, mes: String(x.mes).slice(0, 7), origen: x.origen, generado_en: x.generado_en, total: x.total_boletas, sha256: x.sha256, generado_por: quien(x.docentes), archivo: nombreBitacora(x.mes, x.origen, x.generado_en) })),
    ultimo: { dias, aviso: dias === null || dias > DIAS_AVISO_RESPALDO, limite: DIAS_AVISO_RESPALDO },
    descargas: (d.data ?? []).map(x => ({ id: x.id, descargado_en: x.descargado_en, bytes: x.bytes, sha256: x.sha256, origen: x.origen, por: quien(x.docentes) })),
  }, { headers: sinCache });
}
