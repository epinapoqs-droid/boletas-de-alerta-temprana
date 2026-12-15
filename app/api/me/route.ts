import { NextResponse } from 'next/server';
import { requireDocente } from '@/lib/session';
import { diasDesde, DIAS_AVISO_RESPALDO } from '@/lib/respaldo';

export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  const d = s.docente;
  const respalda = d.es_admin || d.puede_respaldar;
  // Aviso de respaldo: solo para quien puede hacerlo. RLS solo le deja leer el registro de su colegio.
  let respaldo: { dias: number | null; aviso: boolean } | null = null;
  if (respalda) {
    const { data } = await s.supabase.from('respaldos_descargas').select('descargado_en')
      .eq('institucion_id', d.institucion_id).order('descargado_en', { ascending: false }).limit(1).maybeSingle();
    const dias = diasDesde(data?.descargado_en);
    respaldo = { dias, aviso: dias === null || dias > DIAS_AVISO_RESPALDO };
  }
  // Avisos de asistencia sin leer (boletas ATO activadas por ausencias). Si la migración aún no está, 0.
  const av = await s.supabase.from('asistencia_avisos').select('id', { count: 'exact', head: true }).eq('docente_id', d.id).is('leido_en', null);
  const avisos_asistencia = av.error ? 0 : (av.count ?? 0);
  // Auxiliar de asistencia (columna de la migración de asistencia; si aún no existe, false).
  const ax = await s.supabase.from('docentes').select('es_auxiliar').eq('id', d.id).maybeSingle();
  const es_auxiliar = !ax.error && !!(ax.data as { es_auxiliar?: boolean } | null)?.es_auxiliar;
  // Respuestas de familias sin leer en el buzón (si la migración aún no está, 0).
  const bz = await s.supabase.rpc('buzon_no_leidos');
  const buzon_no_leidos = bz.error ? 0 : Number(bz.data ?? 0);
  return NextResponse.json({ avisos_asistencia, es_auxiliar, buzon_no_leidos, nombre: d.nombre_completo, correo: d.correo, es_admin: d.es_admin, puede_crear_estudiantes: d.es_admin || d.puede_crear_estudiantes, puede_ver_historial: d.es_admin || d.puede_ver_historial_ato, puede_respaldar: respalda, respaldo, colegio: d.instituciones?.nombre ?? '' });
}
