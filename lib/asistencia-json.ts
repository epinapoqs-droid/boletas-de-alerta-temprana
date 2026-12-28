// Archivo de asistencia (JSON) para cargar en el Registro Académico: Asistencia → «Cargar de Boletas».
// La base arma cada sección (public.exportar_asistencia); aquí solo se juntan en un archivo.
// Si cambia esta forma, subir VERSION y actualizar lib/asistencia-importar.ts del Registro Académico.
import type { Estado } from '@/lib/asistencia';
import type { MateriaExcel } from '@/lib/excel-asistencia';

export const FORMATO = 'asistencia-mep';
export const VERSION = '1.0.0';

export type GrupoAsistencia = {
  id: string; seccion: string; nivel: number | null; materia: string; docente: string; apoyo_aparte: boolean;
  estudiantes: { id: string; cedula: string; nombre: string; apellido1: string; apellido2: string }[];
  sesiones: { fecha: string; periodo: 1 | 2; lecciones: number; marcas?: [number, number, string][]; fuera?: number[]; justificadas?: number[] }[];
};
export type ParteAsistencia = { colegio: { nombre: string; codigo: string }; anio: number; sin_confirmar: number; grupos: GrupoAsistencia[] };

export function juntarPartes(partes: ParteAsistencia[], datos: { todas: boolean; docente: string; periodo: 1 | 2 | null; generado: string }) {
  const con = partes.filter(p => p.grupos.length);
  const anio = Math.max(...con.map(p => p.anio));
  const grupos = con.filter(p => p.anio === anio).flatMap(p => p.grupos);
  return {
    formato: FORMATO, version: VERSION, origen: 'boletas-ato', generado: datos.generado, alcance: datos.todas ? 'colegio' : 'docente',
    docente: datos.docente, colegio: con[0].colegio, anio, periodo: datos.periodo, grupos,
  };
}

// ---------- Resumen y Excel desde el mismo archivo (pantalla de docentes de apoyo) ----------
export type ResumenApoyo = { nombre: string; lecciones: number; presentes: number; tardias: number; ai: number; justificadas: number; escapadas: number; ausentismo: number; nota: 4 | 5 };
const nombreDe = (e: GrupoAsistencia['estudiantes'][number]) => `${e.nombre} ${e.apellido1} ${e.apellido2}`.replace(/\s+/g, ' ').trim();

/** Totales por estudiante con la marca oficial. Nota del REAC: 4 desde 11,11 % de ausentismo (AI + E); si no, 5. */
export function resumirGrupo(g: GrupoAsistencia): ResumenApoyo[] {
  return g.estudiantes.flatMap((e, i) => {
    const n: Record<string, number> = { T: 0, AI: 0, J: 0, E: 0 }; let lecciones = 0;
    for (const s of g.sesiones) {
      if (s.fuera?.includes(i)) continue;
      lecciones += s.lecciones;
      for (const [k, , estado] of s.marcas ?? []) if (k === i && estado in n) n[estado]++;
    }
    if (!lecciones) return [];
    const ausentismo = Math.round(10000 * (n.AI + n.E) / lecciones) / 100;
    return [{ nombre: nombreDe(e), lecciones, presentes: lecciones - n.T - n.AI - n.J - n.E, tardias: n.T, ai: n.AI, justificadas: n.J, escapadas: n.E, ausentismo, nota: 100 * (n.AI + n.E) / lecciones >= 11.11 ? 4 : 5 }];
  });
}

/** El mismo grupo en la forma que usa el Excel de asistencia. */
export function aMateriaExcel(g: GrupoAsistencia): MateriaExcel {
  const id = (i: number) => String(i);
  const lista = new Set<string>(); const marcas: MateriaExcel['marcas'] = [];
  g.sesiones.forEach((s, k) => {
    g.estudiantes.forEach((_, i) => { if (!s.fuera?.includes(i)) lista.add(`${k}|${i}`); });
    for (const [i, leccion, estado] of s.marcas ?? []) marcas.push({ sesion_id: id(k), estudiante_id: id(i), numero_leccion: leccion, estado: estado as Estado, minutos_retraso: null, nota: '' });
  });
  return {
    seccion: g.seccion, materia: g.materia, lecciones_semana: null, lista, marcas, propias: new Map(),
    sesiones: g.sesiones.map((s, k) => ({ id: id(k), fecha: s.fecha, bloque_inicio: null, cantidad_lecciones: s.lecciones, estado: 'cerrada', periodo: s.periodo })),
    estudiantes: g.estudiantes.map((e, i) => ({ id: id(i), nombre: nombreDe(e) })),
    resumen: ([1, 2] as const).flatMap(periodo => {
      const filas = resumirGrupo({ ...g, sesiones: g.sesiones.filter(s => s.periodo === periodo) });
      return filas.length ? [{ periodo, filas: filas.map(f => ({ ...f, sin_trabajar: 0 })) }] : [];
    }),
  };
}
