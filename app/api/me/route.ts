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
  return NextResponse.json({ nombre: d.nombre_completo, correo: d.correo, es_admin: d.es_admin, puede_crear_estudiantes: d.es_admin || d.puede_crear_estudiantes, puede_ver_historial: d.es_admin || d.puede_ver_historial_ato, puede_respaldar: respalda, respaldo, colegio: d.instituciones?.nombre ?? '' });
}
