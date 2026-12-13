import { z } from 'zod';

// Campos del estudiante que muestra la app. Los de identidad vienen de la base escolar
// del Registro y aquí son de solo lectura; el docente corrige solo los de contacto.
export const STUDENT_FIELDS = [
  ['student_number', 'Código (Registro)', false],
  ['national_id', 'Cédula / identificación', false],
  ['first_name', 'Nombre', false],
  ['first_surname', 'Primer apellido', false],
  ['second_surname', 'Segundo apellido', false],
  ['birth_date', 'Fecha de nacimiento', false],
  ['student_phone', 'Teléfono del estudiante', true],
  ['student_email', 'Correo del estudiante', true],
  ['guardian_name', 'Nombre del encargado', true],
  ['guardian_phone', 'Teléfono del encargado', true],
  ['guardian_email', 'Correo del encargado', true],
  ['address', 'Dirección', true],
  ['notes', 'Observaciones generales', true],
] as const;

export type StudentField = typeof STUDENT_FIELDS[number][0];

export const EMPTY_STUDENT = {
  student_number: '', national_id: '', first_name: '', first_surname: '', second_surname: '',
  student_phone: '', student_email: '', guardian_name: '', guardian_phone: '',
  guardian_email: '', birth_date: '', address: '', notes: '',
};

export type StudentInput = typeof EMPTY_STUDENT;

const texto = (max: number) => z.string().trim().max(max).default('');
const correo = z.union([z.literal(''), z.email('Correo no válido.')]).default('');

export const studentContactSchema = z.object({
  student_phone: texto(40),
  student_email: correo,
  guardian_name: texto(160),
  guardian_phone: texto(40),
  guardian_email: correo,
  address: texto(300),
  notes: texto(1000),
});

// Fila de public.estudiantes (con su matrícula vigente) → forma que usa la interfaz.
export type EstudianteFila = {
  id: string; id_externo: string; cedula: string; nombre: string; apellido1: string; apellido2: string;
  fecha_nacimiento: string | null; telefono: string; correo: string; direccion: string;
  encargado_nombre: string; encargado_telefono: string; encargado_correo: string; observaciones: string;
};

export function aStudent(e: EstudianteFila) {
  return {
    id: e.id, student_number: e.id_externo, national_id: e.cedula, first_name: e.nombre,
    first_surname: e.apellido1, second_surname: e.apellido2, birth_date: e.fecha_nacimiento ?? '',
    student_phone: e.telefono, student_email: e.correo, guardian_name: e.encargado_nombre,
    guardian_phone: e.encargado_telefono, guardian_email: e.encargado_correo, address: e.direccion, notes: e.observaciones,
  };
}

export const ESTUDIANTE_COLUMNAS = 'id, id_externo, cedula, nombre, apellido1, apellido2, fecha_nacimiento, telefono, correo, direccion, encargado_nombre, encargado_telefono, encargado_correo, observaciones';

// Estudiante nuevo (solo admin o docentes con la casilla "Crea estudiantes"). Va a una sección desde el inicio.
export const nuevoEstudianteSchema = z.object({
  seccion_id: z.uuid('Elige la sección.'),
  nombre: z.string().trim().min(1, 'Escribe el nombre.').max(80),
  apellido1: z.string().trim().min(1, 'Escribe el primer apellido.').max(80),
  apellido2: texto(80),
  cedula: texto(30),
  fecha_nacimiento: z.union([z.literal(''), z.iso.date('Fecha no válida.')]).default(''),
  telefono: texto(40),
  correo,
  direccion: texto(300),
  encargado_nombre: texto(160),
  encargado_telefono: texto(40),
  encargado_correo: correo,
});
export type NuevoEstudiante = z.infer<typeof nuevoEstudianteSchema>;
