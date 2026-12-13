export const STUDENT_FIELDS = [
  ['student_number', 'Número de estudiante'],
  ['national_id', 'Cédula / identificación'],
  ['first_name', 'Nombre'],
  ['first_surname', 'Primer apellido'],
  ['second_surname', 'Segundo apellido'],
  ['student_phone', 'Teléfono del estudiante'],
  ['student_email', 'Correo del estudiante'],
  ['guardian_name', 'Nombre del encargado'],
  ['guardian_phone', 'Teléfono del encargado'],
  ['guardian_email', 'Correo del encargado'],
  ['birth_date', 'Fecha de nacimiento'],
  ['address', 'Dirección'],
  ['notes', 'Observaciones generales'],
] as const;

export type StudentField = typeof STUDENT_FIELDS[number][0];

export const EMPTY_STUDENT = {
  student_number: '', national_id: '', first_name: '', first_surname: '', second_surname: '',
  student_phone: '', student_email: '', guardian_name: '', guardian_phone: '',
  guardian_email: '', birth_date: '', address: '', notes: '',
};

export type StudentInput = typeof EMPTY_STUDENT;
