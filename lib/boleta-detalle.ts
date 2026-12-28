import type { createClient } from '@/lib/supabase/server';
import { SECCION_EMBEBIDA, datosSeccion, type SeccionEmbebida } from '@/lib/secciones';

type Cliente = Awaited<ReturnType<typeof createClient>>;

export type Detalle = {
  id: string; estudiante_id: string; fecha_registro: string; estado: string; observaciones: string;
  fecha_activacion: string | null; fecha_cierre: string | null;
  estudiantes: { nombre: string; apellido1: string; apellido2: string; id_externo: string; cedula: string; telefono: string; fecha_nacimiento: string | null; encargado_nombre: string; encargado_telefono: string } | null;
  secciones: SeccionEmbebida;
  boleta_alertas: { codigo: number }[];
  plan_acciones: { orden: number; accion: string; fecha_inicio: string | null; fecha_final: string | null; responsable: string; observaciones: string; institucion_referida: string }[];
  contactos_familia: { orden: number; fecha: string | null; via_contacto: string; persona_contactada: string; comentarios: string }[];
};

// Una boleta completa, con la forma que usa la interfaz y la exportación a Excel.
export async function leerBoleta(supabase: Cliente, id: string) {
  const { data, error } = await supabase.from('boletas')
    .select(`id, estudiante_id, fecha_registro, estado, observaciones, fecha_activacion, fecha_cierre,
      estudiantes(nombre, apellido1, apellido2, id_externo, cedula, telefono, fecha_nacimiento, encargado_nombre, encargado_telefono),
      ${SECCION_EMBEBIDA}, boleta_alertas(codigo),
      plan_acciones(orden, accion, fecha_inicio, fecha_final, responsable, observaciones, institucion_referida),
      contactos_familia(orden, fecha, via_contacto, persona_contactada, comentarios)`)
    .eq('id', id)
    .maybeSingle();
  if (error || !data) return { error, boleta: null };
  return { error: null, boleta: aBoleta(data as unknown as Detalle) };
}

// La misma boleta para los docentes de apoyo, que leen por su propia función (la base decide quién puede).
export async function leerBoletaApoyo(supabase: Cliente, id: string) {
  const { data } = await supabase.rpc('apoyo_boletas', { p_id: id });
  const b = (data as Detalle[] | null)?.[0];
  return b ? aBoleta(b) : null;
}

export type BoletaCompleta = ReturnType<typeof aBoleta>;
export function aBoleta(b: Detalle) {
  const e = b.estudiantes;
  return {
    id: b.id, student_id: b.estudiante_id, ...datosSeccion(b.secciones),
    registration_date: b.fecha_registro, status: b.estado, observations: b.observaciones,
    activation_date: b.fecha_activacion ?? '', closure_date: b.fecha_cierre ?? '',
    first_name: e?.nombre ?? '', first_surname: e?.apellido1 ?? '', second_surname: e?.apellido2 ?? '',
    student_number: e?.id_externo ?? '', national_id: e?.cedula ?? '', student_phone: e?.telefono ?? '',
    birth_date: e?.fecha_nacimiento ?? '', guardian_name: e?.encargado_nombre ?? '', guardian_phone: e?.encargado_telefono ?? '',
    alert_codes: b.boleta_alertas.map(a => a.codigo).sort((x, y) => x - y),
    actions: [...b.plan_acciones].sort((x, y) => x.orden - y.orden).map(a => ({
      action: a.accion, start_date: a.fecha_inicio ?? '', end_date: a.fecha_final ?? '', responsible: a.responsable,
      notes: a.observaciones, referred_institution: a.institucion_referida,
    })),
    contacts: [...b.contactos_familia].sort((x, y) => x.orden - y.orden).map(c => ({
      contact_date: c.fecha ?? '', channel: c.via_contacto, person: c.persona_contactada, notes: c.comentarios,
    })),
  };
}
