import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { STUDENT_FIELDS } from '@/lib/student-fields';

export const runtime = 'nodejs';

const studentRow = z.object(Object.fromEntries(STUDENT_FIELDS.map(([field]) => [field, z.string().trim().max(1000).default('')])));
const importSchema = z.object({ section_id: z.number().int().positive(), rows: z.array(studentRow).min(1).max(2000) });

export async function POST(request: Request) {
  const parsed = importSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Datos de importación no válidos.' }, { status: 400 });
  const sectionExists = db.prepare('SELECT 1 FROM sections WHERE id = ?').get(parsed.data.section_id);
  if (!sectionExists) return NextResponse.json({ error: 'Selecciona una sección válida.' }, { status: 400 });

  const findDuplicate = db.prepare(`SELECT id FROM students WHERE section_id = ? AND (
    (? <> '' AND student_number = ?) OR (? <> '' AND national_id = ?)) LIMIT 1`);
  const insert = db.prepare(`INSERT INTO students
    (section_id, student_number, national_id, first_name, first_surname, second_surname,
     student_phone, student_email, guardian_name, guardian_phone, guardian_email, birth_date, address, notes)
    VALUES (@section_id, @student_number, @national_id, @first_name, @first_surname, @second_surname,
     @student_phone, @student_email, @guardian_name, @guardian_phone, @guardian_email, @birth_date, @address, @notes)`);
  let created = 0;
  let skipped = 0;
  let missingName = 0;
  const saveAll = db.transaction((rows: typeof parsed.data.rows) => {
    for (const row of rows) {
      if (!row.first_name.trim()) { missingName++; skipped++; continue; }
      const number = row.student_number.trim();
      const nationalId = row.national_id.trim();
      if (findDuplicate.get(parsed.data.section_id, number, number, nationalId, nationalId)) { skipped++; continue; }
      insert.run({ ...row, section_id: parsed.data.section_id });
      created++;
    }
  });
  saveAll(parsed.data.rows);
  return NextResponse.json({ created, skipped, missingName });
}
