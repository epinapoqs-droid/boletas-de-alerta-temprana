import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente, todas, type SesionDocente } from '@/lib/session';
import { armarLibro, type MarcaExcel, type MateriaExcel, type ResumenExcel, type SesionExcel } from '@/lib/excel-asistencia';
import type { Asignacion, DetalleSesion } from '@/lib/asistencia';

export const runtime = 'nodejs';
export const maxDuration = 60;

const grupos = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, (i + 1) * n));

async function traer(s: SesionDocente, a: Asignacion): Promise<MateriaExcel> {
  const sb = s.supabase;
  const { data, error } = await sb.rpc('sesiones_de', { p_asignacion: a.id });
  if (error) throw error;
  const sesiones = ((data ?? []) as SesionExcel[]).reverse();
  const lista = new Set<string>(); const marcas: MarcaExcel[] = []; const propias = new Map<string, string>();
  const est = new Map<string, { nombre: string; orden: string }>(); const vistoEn = new Map<string, string>();
  // De a 80 sesiones: la dirección de la consulta no puede ser muy larga.
  for (const ids of grupos(sesiones.map(x => x.id), 80)) {
    type FilaLista = { sesion_id: string; estudiante_id: string; estudiantes: { nombre_completo: string; apellido1: string; apellido2: string } | null };
    const [l, m, j] = await Promise.all([
      todas<FilaLista>((d, h) => sb.from('asistencia_lista').select('sesion_id, estudiante_id, estudiantes(nombre_completo, apellido1, apellido2)').in('sesion_id', ids).order('sesion_id').order('estudiante_id').range(d, h)),
      todas<MarcaExcel>((d, h) => sb.from('asistencia_excepciones').select('sesion_id, estudiante_id, numero_leccion, estado, minutos_retraso, nota').in('sesion_id', ids).order('id').range(d, h)),
      todas<{ sesion_id: string; estudiante_id: string; motivo: string }>((d, h) => sb.from('asistencia_justif_docente').select('sesion_id, estudiante_id, motivo').eq('docente_id', s.docente.id).in('sesion_id', ids).order('sesion_id').order('estudiante_id').range(d, h)),
    ]);
    for (const f of l) {
      lista.add(`${f.sesion_id}|${f.estudiante_id}`); vistoEn.set(f.estudiante_id, f.sesion_id);
      if (f.estudiantes) est.set(f.estudiante_id, { nombre: f.estudiantes.nombre_completo, orden: `${f.estudiantes.apellido1} ${f.estudiantes.apellido2} ${f.estudiantes.nombre_completo}` });
    }
    marcas.push(...m); for (const f of j) propias.set(`${f.sesion_id}|${f.estudiante_id}`, f.motivo);
  }
  // Quien ya se trasladó no se ve en «estudiantes», pero sigue en las listas viejas: su nombre viene en el detalle de la sesión.
  for (const [id, sesion] of vistoEn) {
    if (est.has(id)) continue;
    const d = await sb.rpc('detalle_sesion', { p_sesion: sesion });
    if (d.error) throw d.error;
    for (const e of (d.data as DetalleSesion).estudiantes) if (!est.has(e.id)) est.set(e.id, { nombre: e.nombre, orden: `${e.apellido1} ${e.nombre}` });
  }
  const periodos = [...new Set(sesiones.map(x => x.periodo))].sort();
  const resumen = await Promise.all(periodos.map(async periodo => {
    const r = await sb.rpc('resumen_asistencia', { p_asignacion: a.id, p_periodo: periodo });
    if (r.error) throw r.error;
    return { periodo, filas: (r.data ?? []) as ResumenExcel[] };
  }));
  const estudiantes = [...vistoEn.keys()].map(id => ({ id, nombre: est.get(id)?.nombre ?? 'Estudiante', orden: est.get(id)?.orden ?? '' })).sort((x, y) => x.orden.localeCompare(y.orden, 'es'));
  return { seccion: a.seccion, materia: a.materia, lecciones_semana: a.lecciones_semana, sesiones, estudiantes, lista, marcas, propias, resumen };
}

// Respaldo en Excel de la asistencia del docente: ?seccion=<id> para una sección; sin eso, todas las suyas.
// Solo sus propias materias, también si es administrador (el respaldo del colegio completo está en /respaldo).
export async function GET(request: Request) {
  const seccion = new URL(request.url).searchParams.get('seccion');
  if (seccion && !z.guid().safeParse(seccion).success) return NextResponse.json({ error: 'Sección no válida.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    const { data, error } = await s.supabase.rpc('mis_asignaciones', { p_todas: false });
    if (error) throw error;
    const mias = ((data ?? []) as Asignacion[]).filter(a => a.mia && a.sesiones > 0 && (!seccion || a.seccion_id === seccion));
    if (!mias.length) return NextResponse.json({ error: 'Todavía no hay listas de asistencia para respaldar.' }, { status: 404 });
    const materias: MateriaExcel[] = [];
    for (const g of grupos(mias, 3)) materias.push(...await Promise.all(g.map(a => traer(s, a))));
    const ahora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' });
    const libro = new (await import('exceljs')).default.Workbook();
    armarLibro(libro, materias, { docente: s.docente.nombre_completo, colegio: s.docente.instituciones?.nombre ?? '', generado: `${ahora.slice(0, 10).split('-').reverse().join('/')} ${ahora.slice(11, 16)}` });
    const nombre = `asistencia_${seccion ? mias[0].seccion.replace(/[^\w-]+/g, '-') : 'mis-secciones'}_${ahora.slice(0, 10)}.xlsx`;
    return new NextResponse(Buffer.from(await libro.xlsx.writeBuffer()), { status: 200, headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store',
    } });
  } catch (e) {
    return errorJson(e as { code?: string }, 'No se pudo preparar el respaldo.');
  }
}
