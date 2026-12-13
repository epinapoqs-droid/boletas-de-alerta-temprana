import { z } from 'zod';

const actionSchema = z.object({
  action: z.string().trim().max(500).default(''),
  start_date: z.string().max(20).default(''),
  end_date: z.string().max(20).default(''),
  responsible: z.string().trim().max(160).default(''),
  notes: z.string().trim().max(1000).default(''),
  referred_institution: z.string().trim().max(160).default(''),
});

const contactSchema = z.object({
  contact_date: z.string().max(20).default(''),
  channel: z.string().trim().max(80).default(''),
  person: z.string().trim().max(160).default(''),
  notes: z.string().trim().max(1000).default(''),
});

export const boletaSchema = z.object({
  section_id: z.number().int().positive(),
  student_id: z.number().int().positive(),
  registration_date: z.string().min(1).max(20),
  status: z.enum(['Activada', 'En proceso', 'En espera', 'Cerrada', 'Eliminada']).default('Activada'),
  observations: z.string().trim().max(3000).default(''),
  activation_date: z.string().max(20).default(''),
  closure_date: z.string().max(20).default(''),
  alert_codes: z.array(z.number().int().min(1).max(74)).max(74).default([]),
  actions: z.array(actionSchema).max(30).default([]),
  contacts: z.array(contactSchema).max(30).default([]),
});

export type BoletaInput = z.infer<typeof boletaSchema>;
