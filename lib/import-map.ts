import type { StudentField } from '@/lib/student-fields';

export const HEADER_ALIASES: Record<StudentField, string[]> = {
  student_number: ['numero de estudiante', 'numero de alumno', 'numero', 'no', 'codigo', 'carnet', 'student number'],
  national_id: ['cedula', 'identificacion', 'documento de identidad', 'id estudiante'],
  first_name: ['nombre', 'nombres', 'nombre del estudiante', 'nombre del alumno', 'nombre completo', 'nombre completo del estudiante', 'student name'],
  first_surname: ['primer apellido', 'apellido', 'apellidos', 'apellido 1'],
  second_surname: ['segundo apellido', 'apellido 2'],
  student_phone: ['telefono estudiante', 'telefono del estudiante', 'celular estudiante', 'telefono'],
  student_email: ['correo estudiante', 'correo del estudiante', 'email estudiante'],
  guardian_name: ['encargado', 'nombre del encargado', 'nombre encargado', 'padre madre encargado', 'responsable'],
  guardian_phone: ['telefono encargado', 'telefono del encargado', 'celular encargado', 'telefono responsable'],
  guardian_email: ['correo encargado', 'email encargado', 'correo del encargado'],
  birth_date: ['fecha nacimiento', 'fecha de nacimiento', 'nacimiento'],
  address: ['direccion', 'domicilio'],
  notes: ['observaciones', 'notas', 'informacion adicional'],
};

export function normalizeHeader(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function suggestMapping(headers: string[]) {
  const normalized = headers.map(normalizeHeader);
  return Object.fromEntries(Object.entries(HEADER_ALIASES).map(([field, aliases]) => {
    const accepted = aliases.map(normalizeHeader);
    const index = normalized.findIndex(header => accepted.includes(header));
    return [field, index >= 0 ? index : -1];
  })) as Record<StudentField, number>;
}
