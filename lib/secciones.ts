// Forma común de una sección embebida desde Supabase: secciones(id, nombre, niveles(nombre), anios_lectivos(anio)).
export type SeccionEmbebida = { id: string; nombre: string; niveles: { nombre: string } | null; anios_lectivos: { anio: number } | null } | null;

export const SECCION_EMBEBIDA = 'secciones(id, nombre, niveles(nombre), anios_lectivos(anio))';

export function datosSeccion(s: SeccionEmbebida) {
  return { section_id: s?.id ?? '', section_name: s?.nombre ?? '', grade: s?.niveles?.nombre ?? '', school_year: String(s?.anios_lectivos?.anio ?? '') };
}
