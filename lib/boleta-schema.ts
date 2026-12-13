import { z } from 'zod';

// Lo que la interfaz manda al guardar una boleta. Los ids son uuid de Supabase.
// Las fechas llegan como 'AAAA-MM-DD' o vacías; la función guardar_boleta convierte '' en null.
const fecha = z.string().regex(/^(\d{4}-\d{2}-\d{2})?$/, 'Fecha no válida.').default('');

const actionSchema = z.object({
  action: z.string().trim().max(500).default(''),
  start_date: fecha,
  end_date: fecha,
  responsible: z.string().trim().max(160).default(''),
  notes: z.string().trim().max(1000).default(''),
  referred_institution: z.string().trim().max(160).default(''),
});

const contactSchema = z.object({
  contact_date: fecha,
  channel: z.string().trim().max(80).default(''),
  person: z.string().trim().max(160).default(''),
  notes: z.string().trim().max(1000).default(''),
});

export const boletaSchema = z.object({
  section_id: z.uuid('Selecciona una sección.'),
  student_id: z.uuid('Selecciona un estudiante.'),
  registration_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha de registro no válida.'),
  status: z.enum(['Activada', 'En proceso', 'En espera', 'Cerrada', 'Eliminada']).default('Activada'),
  observations: z.string().trim().max(3000).default(''),
  activation_date: fecha,
  closure_date: fecha,
  alert_codes: z.array(z.number().int().min(1).max(74)).min(1, 'Selecciona al menos una alerta.').max(74),
  actions: z.array(actionSchema).max(30).default([]),
  contacts: z.array(contactSchema).max(30).default([]),
});

export type BoletaInput = z.infer<typeof boletaSchema>;

// Convierte lo que manda la interfaz al formato de public.guardar_boleta.
export function aGuardarBoleta(d: BoletaInput) {
  return {
    estudiante_id: d.student_id,
    seccion_id: d.section_id,
    fecha_registro: d.registration_date,
    estado: d.status,
    observaciones: d.observations,
    fecha_activacion: d.activation_date,
    fecha_cierre: d.closure_date,
    alertas: [...new Set(d.alert_codes)],
    acciones: d.actions.map(a => ({ accion: a.action, fecha_inicio: a.start_date, fecha_final: a.end_date, responsable: a.responsible, observaciones: a.notes, institucion_referida: a.referred_institution })),
    contactos: d.contacts.map(c => ({ fecha: c.contact_date, via_contacto: c.channel, persona_contactada: c.person, comentarios: c.notes })),
  };
}
