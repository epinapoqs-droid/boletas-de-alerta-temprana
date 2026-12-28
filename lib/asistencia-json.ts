// Archivo de asistencia (JSON) para cargar en el Registro Académico: Asistencia → «Cargar de Boletas».
// La base arma cada sección (public.exportar_asistencia); aquí solo se juntan en un archivo.
// Si cambia esta forma, subir VERSION y actualizar lib/asistencia-importar.ts del Registro Académico.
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
