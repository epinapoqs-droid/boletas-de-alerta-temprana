// @skill: importar-con-simulacro
import { z } from 'zod';

// Machote de la base escolar JSON 1.0.0, el mismo que valida el Registro Académico MEP
// (copiado de academic-register/app/api/sections/import-base/route.ts). Se usa en el navegador
// para revisar el archivo antes de mandarlo a Supabase; la base vuelve a comprobarlo todo.
const externalId = z.string().trim().min(1).max(100);
const opt = (max: number) => z.string().trim().max(max).nullish();
const yearSchema = z.object({ id: externalId, institutionId: externalId.optional(), year: z.coerce.number().int().min(2000).max(2100) });
const gradeSchema = z.object({ id: externalId, institutionId: externalId.optional(), name: z.string().trim().min(1).max(100), level: z.coerce.number().int().min(1).max(12) });
const teacherSchema = z.object({ id: externalId, institutionId: externalId.optional(), fullName: opt(200), firstName: opt(100), lastName1: opt(100), lastName2: opt(100), email: opt(200) });
const sectionSchema = z.object({ id: externalId, institutionId: externalId.optional(), gradeId: externalId, academicYearId: externalId, name: z.string().trim().min(1).max(200), guideTeacherId: externalId.nullish() });
const studentSchema = z.object({ id: externalId, institutionId: externalId.optional(), officialId: opt(30), firstName: z.string().trim().min(1).max(100), lastName1: z.string().trim().min(1).max(100), lastName2: opt(100), email: opt(200), status: z.string().nullish() });
const enrollmentSchema = z.object({ id: externalId.nullish(), studentId: externalId, institutionId: externalId.optional(), academicYearId: externalId, gradeId: externalId, sectionId: externalId, isCurrent: z.boolean().optional().default(true), status: z.string().nullish() });
const atoSchema = z.object({ id: externalId, studentId: externalId, sectionId: externalId.nullish(), fechaRegistro: z.string().trim().min(1).max(50), alertas: z.array(z.coerce.number().int().min(1).max(74)).max(74).optional().default([]) }).passthrough();

export const baseEscolarSchema = z.object({
  schemaVersion: z.literal('1.0.0', { error: 'El archivo no es una base escolar versión 1.0.0.' }),
  metadata: z.object({ source: z.string().optional() }).passthrough().optional(),
  institution: z.object({ id: externalId.optional(), name: z.string().trim().min(1).max(200), institutionalCode: z.string().trim().max(50).nullish() }).passthrough(),
  academicYears: z.array(yearSchema).min(1).max(20),
  grades: z.array(gradeSchema).min(1).max(20),
  teachers: z.array(teacherSchema).max(500).optional().default([]),
  sections: z.array(sectionSchema).min(1).max(500),
  students: z.array(studentSchema).max(25000),
  enrollments: z.array(enrollmentSchema).max(50000),
  modules: z.object({ ato: z.object({ boletas: z.array(atoSchema).max(50000).optional().default([]) }).passthrough().optional() }).passthrough().optional().default({}),
}).passthrough();

export type BaseEscolar = z.infer<typeof baseEscolarSchema>;

// Mismas comprobaciones que hace el Registro antes de cargar. Devuelve el primer problema o null.
export function revisarBase(raw: unknown): { ok: true; base: BaseEscolar } | { ok: false; error: string } {
  const parsed = baseEscolarSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `El archivo no coincide con el machote 1.0.0 (${i?.path.join('.') || 'raíz'}: ${i?.message}).` };
  }
  const b = parsed.data;
  const unicos = (xs: { id: string }[]) => new Set(xs.map(x => x.id)).size === xs.length;
  if (![b.academicYears, b.grades, b.teachers, b.sections, b.students].every(unicos)) return { ok: false, error: 'El archivo contiene identificadores repetidos.' };
  const inst = b.institution.id;
  const otros = [...b.academicYears, ...b.grades, ...b.teachers, ...b.sections, ...b.students, ...b.enrollments].some(x => x.institutionId && inst && x.institutionId !== inst);
  if (otros) return { ok: false, error: 'El archivo mezcla registros de más de un colegio.' };
  const anios = new Set(b.academicYears.map(x => x.id)), niveles = new Set(b.grades.map(x => x.id)), docentes = new Set(b.teachers.map(x => x.id));
  const secciones = new Map(b.sections.map(s => [s.id, s]));
  const estudiantes = new Set(b.students.map(s => s.id));
  for (const s of b.sections) {
    if (!anios.has(s.academicYearId) || !niveles.has(s.gradeId)) return { ok: false, error: `La sección ${s.name} apunta a un grado o año lectivo inexistente.` };
    if (s.guideTeacherId && !docentes.has(s.guideTeacherId)) return { ok: false, error: `La sección ${s.name} apunta a un docente guía inexistente.` };
  }
  const vigentes = new Set<string>();
  for (const m of b.enrollments.filter(m => m.isCurrent && (m.status ?? 'active').toLowerCase() === 'active')) {
    const s = secciones.get(m.sectionId);
    if (!estudiantes.has(m.studentId) || !s || !niveles.has(m.gradeId) || !anios.has(m.academicYearId)) return { ok: false, error: `La matrícula ${m.id ?? m.studentId} apunta a un estudiante, sección, grado o año inexistente.` };
    if (s.gradeId !== m.gradeId || s.academicYearId !== m.academicYearId) return { ok: false, error: `La matrícula del estudiante ${m.studentId} no coincide con el grado y año de su sección.` };
    const k = `${m.academicYearId}|${m.studentId}`;
    if (vigentes.has(k)) return { ok: false, error: `El estudiante ${m.studentId} tiene más de una matrícula vigente en el mismo año.` };
    vigentes.add(k);
  }
  const boletas = b.modules?.ato?.boletas ?? [];
  if (new Set(boletas.map(x => x.id)).size !== boletas.length) return { ok: false, error: 'El módulo ATO contiene boletas con identificadores repetidos.' };
  const sinEst = boletas.find(x => !estudiantes.has(x.studentId));
  if (sinEst) return { ok: false, error: `La boleta ATO ${sinEst.id} apunta a un estudiante inexistente.` };
  return { ok: true, base: b };
}

// Resumen que devuelve public.importar_base.
export type ResumenCarga = {
  aplicado: boolean;
  colegio?: { accion: 'reemplaza_prueba' | 'coincide' | 'prueba'; nombre: string; codigo: string };
  borrados_prueba?: { secciones: number; estudiantes: number; boletas: number };
  anios_nuevos: number; niveles_nuevos: number;
  docentes: { por_correo: number; por_nombre: number; por_codigo: number; creados_sin_cuenta: number; ignorados: number; lista_creados: { nombre: string; correo: string }[] };
  secciones: { nuevas: number; actualizadas: number; sin_guia: number };
  estudiantes: { nuevos: number; ya_estaban: number };
  matriculas: { nuevas: number; iguales: number; se_respeta_la_web: number; lista_web: { estudiante: string; en_la_web: string; en_el_archivo: string }[] };
  boletas: { nuevas: number; ya_estaban: number; sin_estudiante: number };
};
