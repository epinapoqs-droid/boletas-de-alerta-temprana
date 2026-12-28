import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';
import { armarLibro } from '@/lib/excel-asistencia';
import { aMateriaExcel, type ParteAsistencia } from '@/lib/asistencia-json';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Asistencia de una sección, todas las materias, en Excel: ?seccion=<id>&periodo=1|2 (sin período, todo el año).
// La base decide quién puede: docentes de apoyo, auxiliares y administración.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const p = z.object({ seccion: z.guid(), periodo: z.enum(['1', '2']).nullable() }).safeParse({ seccion: q.get('seccion'), periodo: q.get('periodo') });
  if (!p.success) return NextResponse.json({ error: 'Sección o período no válido.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  try {
    const { data, error } = await s.supabase.rpc('exportar_asistencia', { p_seccion: p.data.seccion, p_todas: true, p_periodo: p.data.periodo ? Number(p.data.periodo) : null });
    if (error) throw error;
    const parte = data as ParteAsistencia;
    if (!parte.grupos.length) return NextResponse.json({ error: 'Esa sección no tiene listas confirmadas en ese período.' }, { status: 404 });
    const ahora = new Date().toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' });
    const libro = new (await import('exceljs')).default.Workbook();
    armarLibro(libro, parte.grupos.map(aMateriaExcel), { docente: s.docente.nombre_completo, colegio: parte.colegio.nombre, generado: `${ahora.slice(0, 10).split('-').reverse().join('/')} ${ahora.slice(11, 16)}`, fechas: null });
    const nombre = `asistencia_${parte.grupos[0].seccion.replace(/[^\w-]+/g, '-')}_${p.data.periodo ? `periodo-${p.data.periodo}` : 'todo'}_${ahora.slice(0, 10)}.xlsx`;
    return new NextResponse(Buffer.from(await libro.xlsx.writeBuffer()), { status: 200, headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`, 'Cache-Control': 'no-store',
    } });
  } catch (e) {
    return errorJson(e as { code?: string }, 'No se pudo preparar el Excel.');
  }
}
