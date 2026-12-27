// @skill: excel-oficial-y-reportes
import type { Workbook, Worksheet } from 'exceljs';
import { contarLecciones, nombreRango, type Estado, type RangoFechas } from '@/lib/asistencia';

// Respaldo de asistencia en Excel: una hoja «Contenido», y por cada materia la lista día por día y su resumen;
// al final, «Marcas» con cada tardía, ausencia, justificación y escapada. Solo arma el libro: los datos los trae la ruta.
export type SesionExcel = { id: string; fecha: string; bloque_inicio: number | null; cantidad_lecciones: number; estado: string; periodo: number };
export type MarcaExcel = { sesion_id: string; estudiante_id: string; numero_leccion: number; estado: Estado; minutos_retraso: number | null; nota: string };
export type ResumenExcel = { nombre: string; lecciones: number; presentes: number; tardias: number; ai: number; justificadas: number; escapadas: number; sin_trabajar: number; ausentismo: string | number | null; nota: number | null };
export type MateriaExcel = {
  seccion: string; materia: string; lecciones_semana: number | null;
  sesiones: SesionExcel[]; // de la más vieja a la más nueva
  estudiantes: { id: string; nombre: string }[];
  lista: Set<string>; // `${sesion}|${estudiante}`: quién estaba en la lista de cada sesión
  marcas: MarcaExcel[];
  propias: Map<string, string>; // `${sesion}|${estudiante}` → motivo que el docente justificó en su registro
  resumen: { periodo: number; filas: ResumenExcel[] }[];
};

// Resumen de un rango de fechas (la base solo resume períodos completos): listas confirmadas de esta materia.
// Va sin nota: la del REAC se saca del período entero.
export function resumirRango(m: Pick<MateriaExcel, 'sesiones' | 'estudiantes' | 'lista' | 'marcas'>): MateriaExcel['resumen'] {
  return [...new Set(m.sesiones.map(s => s.periodo))].sort().map(periodo => {
    const ses = m.sesiones.filter(s => s.estado === 'cerrada' && s.periodo === periodo); const ids = new Set(ses.map(s => s.id));
    return { periodo, filas: m.estudiantes.flatMap(e => {
      const lecciones = ses.reduce((n, s) => n + (m.lista.has(`${s.id}|${e.id}`) ? s.cantidad_lecciones : 0), 0);
      if (!lecciones) return [];
      const n = { P: 0, PN: 0, T: 0, AI: 0, J: 0, E: 0 } as Record<Estado, number>;
      for (const x of m.marcas) if (x.estudiante_id === e.id && ids.has(x.sesion_id)) n[x.estado]++;
      return [{ nombre: e.nombre, lecciones, presentes: lecciones - n.T - n.AI - n.J - n.E, tardias: n.T, ai: n.AI, justificadas: n.J, escapadas: n.E, sin_trabajar: n.PN,
        ausentismo: Math.round(10000 * (n.AI + n.E) / lecciones) / 100, nota: null }];
    }) };
  });
}

const NOMBRE: Record<Estado, string> = { P: 'Presente', PN: 'Presente, no trabajó', T: 'Tardía', AI: 'Ausencia injustificada', J: 'Ausencia justificada', E: 'Escapada' };
const CORTO: Record<Estado, string> = { P: 'P', PN: 'PN', T: 'T', AI: 'AI', J: 'J', E: 'E' };
const FONDO: Partial<Record<Estado, string>> = { PN: 'FFFBE3D6', T: 'FFFDF0CF', AI: 'FFFDE2E2', J: 'FFE2EBFD', E: 'FFECE4FB' };
const GRAVEDAD: Estado[] = ['E', 'AI', 'J', 'T', 'PN'];
const dia = (iso: string) => iso.split('-').reverse().join('/');
const relleno = (argb: string) => ({ type: 'pattern' as const, pattern: 'solid' as const, fgColor: { argb } });

function encabezar(h: Worksheet, fila: number) {
  const r = h.getRow(fila);
  r.eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = relleno('FF14657A'); c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
  r.getCell(1).alignment = { horizontal: 'left', vertical: 'middle' };
}
// Excel no acepta \ / ? * [ ] : ni más de 31 letras, ni dos hojas con el mismo nombre.
function nombreHoja(libro: Workbook, base: string, sufijo = '') {
  const limpio = base.replace(/[\\/?*[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim() || 'Hoja';
  for (let n = 1; ; n++) {
    const fin = `${n > 1 ? ` ${n}` : ''}${sufijo}`; const nombre = limpio.slice(0, 31 - fin.length).trim() + fin;
    if (!libro.worksheets.some(h => h.name.toLowerCase() === nombre.toLowerCase())) return nombre;
  }
}

export function armarLibro(libro: Workbook, materias: MateriaExcel[], datos: { docente: string; colegio: string; generado: string; fechas: RangoFechas | null }) {
  const rotulo = datos.fechas ? `Del ${dia(datos.fechas.desde)} al ${dia(datos.fechas.hasta)}` : 'Todo el año';
  const portada = libro.addWorksheet('Contenido');
  portada.columns = [{ width: 16 }, { width: 38 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 14 }, { width: 14 }];
  portada.addRow(['Respaldo de asistencia']).font = { bold: true, size: 16 };
  portada.addRow(['Colegio', datos.colegio]); portada.addRow(['Docente', datos.docente]); portada.addRow(['Generado', datos.generado]);
  portada.addRow(['Fechas', rotulo]);
  portada.addRow(['Sección', 'Materia', 'Estudiantes', 'Listas', 'Sin confirmar', 'Primera', 'Última']); encabezar(portada, 6);
  for (const m of materias) portada.addRow([m.seccion, m.materia, m.estudiantes.length, m.sesiones.length, m.sesiones.filter(s => s.estado !== 'cerrada').length,
    m.sesiones[0] ? dia(m.sesiones[0].fecha) : '—', m.sesiones.length ? dia(m.sesiones[m.sesiones.length - 1].fecha) : '—']);
  portada.addRow([]);
  portada.addRow(['Claves']).font = { bold: true };
  for (const e of Object.keys(NOMBRE) as Estado[]) { const r = portada.addRow([CORTO[e], NOMBRE[e]]); if (FONDO[e]) r.getCell(1).fill = relleno(FONDO[e]); }
  portada.addRow(['P-P-AI', 'Una marca por lección, en orden, cuando no son iguales']);
  portada.addRow(['(vacío)', 'El estudiante no estaba en la lista de ese día']);
  portada.addRow([]);
  portada.addRow(['Los resúmenes solo cuentan las listas confirmadas. Contiene datos de estudiantes: guárdalo en un lugar protegido.']);
  if (datos.fechas) portada.addRow(['El resumen es solo de estas fechas y de tus listas, y va sin nota: la nota del REAC se calcula con el período completo.']);

  for (const m of materias) {
    const titulo = `${m.seccion} · ${m.materia}`;
    const porCelda = new Map<string, MarcaExcel[]>();
    for (const x of m.marcas) { const k = `${x.sesion_id}|${x.estudiante_id}`; const l = porCelda.get(k); if (l) l.push(x); else porCelda.set(k, [x]); }

    const h = libro.addWorksheet(nombreHoja(libro, `${m.seccion} ${m.materia}`), { views: [{ state: 'frozen', xSplit: 1, ySplit: 3 }] });
    h.addRow([titulo]).font = { bold: true, size: 14 };
    h.addRow([`${m.sesiones.length} lista(s)${m.lecciones_semana ? ` · ${m.lecciones_semana} lecciones por semana` : ''}`]);
    h.addRow(['Estudiante', ...m.sesiones.map(s => `${dia(s.fecha)}\n${s.bloque_inicio ? `Lección ${nombreRango(s.bloque_inicio, s.cantidad_lecciones)}` : contarLecciones(s.cantidad_lecciones)}${s.estado === 'cerrada' ? '' : '\nSin confirmar'}`)]);
    encabezar(h, 3); h.getRow(3).height = 48; h.getColumn(1).width = 38;
    for (const e of m.estudiantes) {
      const r = h.addRow([e.nombre]);
      m.sesiones.forEach((s, i) => {
        const k = `${s.id}|${e.id}`; if (!m.lista.has(k)) return;
        const l: Estado[] = Array.from({ length: s.cantidad_lecciones }, () => 'P');
        for (const x of porCelda.get(k) ?? []) l[x.numero_leccion - 1] = x.estado;
        const c = r.getCell(i + 2); c.value = new Set(l).size === 1 ? CORTO[l[0]] : l.map(x => CORTO[x]).join('-');
        c.alignment = { horizontal: 'center' };
        const peor = GRAVEDAD.find(x => l.includes(x)); const f = peor && FONDO[peor]; if (f) c.fill = relleno(f);
      });
    }
    m.sesiones.forEach((_, i) => { h.getColumn(i + 2).width = 16; });

    const q = libro.addWorksheet(nombreHoja(libro, `${m.seccion} ${m.materia}`, ' resumen'), { views: [{ state: 'frozen', xSplit: 1, ySplit: 2 }] });
    q.addRow([`${titulo} · ${datos.fechas ? `Resumen ${rotulo.toLowerCase()}` : 'Resumen REAC'}`]).font = { bold: true, size: 14 };
    q.addRow(['Estudiante', 'Período', 'Lecciones', 'Presente', 'Tardías', 'Ausencias injust.', 'Justificadas', 'Escapadas', 'No trabajó', 'Ausentismo %', ...(datos.fechas ? [] : ['Nota'])]); encabezar(q, 2);
    q.getColumn(1).width = 38; for (let i = 2; i <= 11; i++) q.getColumn(i).width = 13;
    for (const p of m.resumen) for (const f of p.filas) q.addRow([f.nombre, p.periodo, f.lecciones, f.presentes, f.tardias, f.ai, f.justificadas, f.escapadas, f.sin_trabajar, f.ausentismo === null ? null : Number(f.ausentismo), ...(datos.fechas ? [] : [f.nota])]);
    if (!m.resumen.some(p => p.filas.length)) q.addRow(['Todavía no hay listas confirmadas.']);
    else q.autoFilter = { from: { row: 2, column: 1 }, to: { row: q.rowCount, column: datos.fechas ? 10 : 11 } };
  }

  const d = libro.addWorksheet(nombreHoja(libro, 'Marcas'), { views: [{ state: 'frozen', ySplit: 1 }] });
  d.addRow(['Estudiante', 'Sección', 'Materia', 'Fecha', 'Período', 'Lección', 'Marca', 'Minutos tarde', 'Nota', 'Justificada en mi registro', 'Lista']); encabezar(d, 1);
  [38, 10, 28, 12, 9, 9, 24, 10, 30, 34, 14].forEach((w, i) => { d.getColumn(i + 1).width = w; });
  for (const m of materias) {
    const ses = new Map(m.sesiones.map((s, i) => [s.id, { ...s, i }])); const est = new Map(m.estudiantes.map((e, i) => [e.id, { ...e, i }]));
    const filas = m.marcas.map(x => ({ x, s: ses.get(x.sesion_id), e: est.get(x.estudiante_id) })).sort((a, b) => (a.s?.i ?? 0) - (b.s?.i ?? 0) || (a.e?.i ?? 0) - (b.e?.i ?? 0) || a.x.numero_leccion - b.x.numero_leccion);
    for (const { x, s, e } of filas) if (s) d.addRow([e?.nombre ?? '', m.seccion, m.materia, dia(s.fecha), s.periodo, (s.bloque_inicio ?? 1) + x.numero_leccion - 1, NOMBRE[x.estado], x.minutos_retraso, x.nota,
      x.estado === 'AI' ? m.propias.get(`${x.sesion_id}|${x.estudiante_id}`) ?? '' : '', s.estado === 'cerrada' ? 'Confirmada' : 'Sin confirmar']);
  }
  if (d.rowCount > 1) d.autoFilter = { from: { row: 1, column: 1 }, to: { row: d.rowCount, column: 11 } };
}
