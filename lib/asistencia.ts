// @skill: asistencia-por-excepciones
// Registro de asistencia (REAC 2026): tipos y ayudas compartidas por las pantallas.
// P presente (no se guarda) · T tardía · AI ausencia injustificada · J justificada · E escapada.
// PN = presente, no trabajó («P roja»): solo en materias de apoyo como FAE; cuenta como presente y la ve
// el docente de la materia principal (Matemática), que es quien pone la nota.
// Solo AI y E cuentan para el % de ausentismo (igual que el Registro Académico).

export const ESTADOS = ['P', 'PN', 'T', 'AI', 'J', 'E'] as const;
export type Estado = (typeof ESTADOS)[number];

export const ESTADO_INFO: Record<Estado, { nombre: string; clase: string }> = {
  P: { nombre: 'Presente', clase: 'asis-p' },
  PN: { nombre: 'Presente, no trabajó', clase: 'asis-pn' },
  T: { nombre: 'Tardía', clase: 'asis-t' },
  AI: { nombre: 'Ausencia injustificada', clase: 'asis-ai' },
  J: { nombre: 'Justificada', clase: 'asis-j' },
  E: { nombre: 'Escapada', clase: 'asis-e' },
};

// Al marcar se pasa de P → T → AI → E → P (en FAE: P → P roja → T → AI → E → P).
// La J se pone con «Justificar» (pide motivo).
export function siguiente(e: Estado, apoyo = false): Estado {
  if (e === 'P') return apoyo ? 'PN' : 'T';
  return e === 'PN' ? 'T' : e === 'T' ? 'AI' : e === 'AI' ? 'E' : 'P';
}
// Lo que se lee en la celda: la P roja se escribe «P».
export const letra = (e: Estado) => e === 'PN' ? 'P' : e;

// «3P», «1P + 1T + 1AI»: cómo se lee la asistencia de un estudiante en la sesión.
export function resumenLecciones(lecciones: Estado[]): string {
  const n: Partial<Record<Estado, number>> = {};
  for (const e of lecciones) n[e] = (n[e] ?? 0) + 1;
  return ESTADOS.filter(e => n[e]).map(e => e === 'PN' ? `${n[e]}P roja` : `${n[e]}${e}`).join(' + ') || '—';
}

export type Asignacion = {
  id: string; seccion_id: string; seccion: string; nivel: string; nivel_orden: number;
  materia_id: string; materia_codigo: string; materia: string; lecciones_semana: number | null;
  grupo_dividido: boolean; en_grupo: number; estudiantes: number; sesiones: number; abiertas: number; ultima: string | null;
  apoyos: string; es_apoyo: boolean; periodo_actual: 1 | 2; docente: string; mia: boolean;
  unificada?: boolean; // el mismo docente da la materia y su apoyo: se muestra como una sola
};
export type SesionFila = { id: string; fecha: string; bloque_inicio: number | null; cantidad_lecciones: number; estado: 'abierta' | 'cerrada' | 'reabierta'; estudiantes: number; ausentes: number; tardias: number; periodo: 1 | 2 };
export type EstudianteSesion = { id: string; nombre: string; apellido1: string; agregado: boolean; justif_propia: string | null; lecciones: Estado[]; minutos: (number | null)[] };
export type DetalleSesion = {
  id: string; fecha: string; bloque_inicio: number | null; cantidad_lecciones: number; periodo: 1 | 2; estado: 'abierta' | 'cerrada' | 'reabierta';
  confirmada_en: string | null; motivo_reapertura: string | null; seccion: string; seccion_id: string; materia: string; docente: string;
  puedo_editar: boolean; puedo_justificar: boolean; puedo_reabrir: boolean; puedo_justificar_propio: boolean; es_apoyo: boolean; materia_principal: string | null;
  estudiantes: EstudianteSesion[]; fuera_de_lista: { id: string; nombre: string }[];
  boletas_automaticas: { estudiante: string; accion: 'creada' | 'alerta_agregada'; fechas: string[] }[];
};
export type ResumenFila = { estudiante_id: string; nombre: string; lecciones: number; presentes: number; tardias: number; ai: number; justificadas: number; escapadas: number; sin_trabajar: number; lecciones_apoyo: number; ausentismo: string | number | null; nota: number; racha: number; justificadas_propias: number; ausentismo_docente: string | number | null; nota_docente: number };
export type Aviso = { id: string; tipo: 'ato_creada' | 'ato_alerta_agregada'; texto: string; creado_en: string; leido: boolean };
export type Bloque = { numero: number; hora_inicio: string; hora_fin: string; par: number | null };
export type MateriaSeccion = { materia_id: string; codigo: string; nombre: string; lecciones_semana: number | null; grupo: string | null; en_plan: boolean; mia: boolean; otros: string };

// Períodos como en el Registro Académico (current_period): I o II.
export const nombrePeriodo = (p: number | null | undefined) => p === 2 ? 'II Período' : p === 1 ? 'I Período' : 'Todo el año';

export const hoyCR = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Costa_Rica' }).slice(0, 10);
// Rangos de fechas para el respaldo de asistencia. La semana va de lunes a domingo.
export type RangoFechas = { desde: string; hasta: string };
export type Atajo = 'semana' | 'semana-pasada' | 'mes' | 'mes-pasado';
export function rangoDe(atajo: Atajo, hoy: string): RangoFechas {
  const [a, m, d] = hoy.split('-').map(Number);
  const iso = (mes: number, dia: number) => new Date(Date.UTC(a, mes, dia)).toISOString().slice(0, 10);
  if (atajo === 'mes') return { desde: iso(m - 1, 1), hasta: iso(m, 0) };
  if (atajo === 'mes-pasado') return { desde: iso(m - 2, 1), hasta: iso(m - 1, 0) };
  const lunes = d - (new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7 - (atajo === 'semana-pasada' ? 7 : 0);
  return { desde: iso(m - 1, lunes), hasta: iso(m - 1, lunes + 6) };
}
export const hhmm = (t: string) => t.slice(0, 5);
export function fechaLarga(iso: string) {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d, 12)).toLocaleDateString('es-CR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
// @skill-inicio: horario-por-lecciones
// La sesión guarda la primera lección del día (bloque_inicio) y cuántas seguidas son.
export type Rango = { inicio: number; cantidad: number };
// Lecciones que ya tienen lista en esa fecha.
export function leccionesOcupadas(sesiones: Pick<SesionFila, 'fecha' | 'bloque_inicio' | 'cantidad_lecciones'>[], fecha: string): Set<number> {
  const s = new Set<number>();
  for (const x of sesiones) if (x.fecha === fecha && x.bloque_inicio) for (let i = 0; i < x.cantidad_lecciones; i++) s.add(x.bloque_inicio + i);
  return s;
}
// Cuántas lecciones seguidas caben desde `inicio`: hasta el final del día o hasta la próxima ya registrada.
export function maxLecciones(bloques: Bloque[], inicio: number, ocupadas: Set<number>): number {
  let n = 0;
  while (bloques.some(b => b.numero === inicio + n) && !ocupadas.has(inicio + n)) n++;
  return n;
}
const aMinutos = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
// Horas de un tramo según el horario del colegio. Lo que queda libre entre una lección y la siguiente es receso;
// desde 30 minutos, almuerzo. No cuentan como lección, pero sí corren la hora final.
export function horarioDe(bloques: Bloque[], { inicio, cantidad }: Rango) {
  const l = bloques.filter(b => b.numero >= inicio && b.numero < inicio + cantidad).sort((a, b) => a.numero - b.numero);
  if (!l.length) return null;
  const pausas = l.slice(1).map((b, i) => aMinutos(b.hora_inicio) - aMinutos(l[i].hora_fin)).filter(m => m > 0)
    .map(minutos => ({ tipo: minutos >= 30 ? 'almuerzo' as const : 'receso' as const, minutos }));
  return { desde: hhmm(l[0].hora_inicio), hasta: hhmm(l[l.length - 1].hora_fin), pausas };
}
// «3.ª», «5.ª a 7.ª».
export const nombreRango = (inicio: number, cantidad: number) => cantidad > 1 ? `${inicio}.ª a ${inicio + cantidad - 1}.ª` : `${inicio}.ª`;
export const contarLecciones = (n: number) => `${n} ${n === 1 ? 'lección' : 'lecciones'}`;
// @skill-fin: horario-por-lecciones
