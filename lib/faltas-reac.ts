// @skill: incidencias-con-reglamento
/**
 * Categorías de faltas del REAC 2026 (MEP, artículos 152–157) y sus colores.
 * El catálogo completo vive en la base (tabla faltas_reac, migración 20261216173040_incidencias_reac);
 * se copió del Registro Académico MEP (lib/faltas-mep.ts).
 */
export const CATEGORIAS = ['Muy Leve', 'Leve', 'Grave', 'Muy Grave', 'Gravísima'] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const COLOR_CATEGORIA: Record<Categoria, { bg: string; text: string; border: string; dot: string }> = {
  'Muy Leve': { bg: '#f0f9ff', text: '#0369a1', border: '#bae6fd', dot: '#38bdf8' },
  'Leve': { bg: '#fefce8', text: '#854d0e', border: '#fde68a', dot: '#eab308' },
  'Grave': { bg: '#fff7ed', text: '#9a3412', border: '#fed7aa', dot: '#f97316' },
  'Muy Grave': { bg: '#fef2f2', text: '#991b1b', border: '#fecaca', dot: '#ef4444' },
  'Gravísima': { bg: '#faf5ff', text: '#7e22ce', border: '#e9d5ff', dot: '#a855f7' },
};
