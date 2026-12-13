import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';

export const runtime = 'nodejs';

const studentSchema = z.object({
  section_id: z.number().int().positive(),
  student_number: z.string().trim().max(40).default(''),
  national_id: z.string().trim().max(40).default(''),
  first_name: z.string().trim().min(1, 'El nombre es obligatorio.').max(100),
  first_surname: z.string().trim().max(100).default(''),
  second_surname: z.string().trim().max(100).default(''),
  student_phone: z.string().trim().max(40).default(''),
  student_email: z.string().trim().max(160).default(''),
  guardian_name: z.string().trim().max(160).default(''),
  guardian_phone: z.string().trim().max(40).default(''),
  guardian_email: z.string().trim().max(160).default(''),
  birth_date: z.string().trim().max(20).default(''),
  address: z.string().trim().max(300).default(''),
  notes: z.string().trim().max(1000).default(''),
});

export async function GET(request: NextRequest) {
  const sectionId = Number(request.nextUrl.searchParams.get('sectionId') || 0);
  const query = (request.nextUrl.searchParams.get('q') || '').trim();
  let sql = `SELECT st.*, s.name AS section_name, s.grade, s.school_year
             FROM students st JOIN sections s ON s.id = st.section_id WHERE 1=1`;
  const params: (number | string)[] = [];
  if (sectionId > 0) { sql += ' AND st.section_id = ?'; params.push(sectionId); }
  if (query) {
    sql += ` AND (st.first_name LIKE ? OR st.first_surname LIKE ? OR st.second_surname LIKE ?
              OR st.student_number LIKE ? OR st.national_id LIKE ?)`;
    const pattern = `%${query}%`;
    params.push(pattern, pattern, pattern, pattern, pattern);
  }
  sql += ' ORDER BY st.first_surname, st.second_surname, st.first_name LIMIT 1000';
  return NextResponse.json(db.prepare(sql).all(...params));
}

export async function POST(request: Request) {
  const parsed = studentSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const sectionExists = db.prepare('SELECT 1 FROM sections WHERE id = ?').get(parsed.data.section_id);
  if (!sectionExists) return NextResponse.json({ error: 'Selecciona una sección válida.' }, { status: 400 });
  const d = parsed.data;
  try {
    const duplicate = db.prepare(`SELECT student_number, national_id FROM students
      WHERE section_id = ? AND ((? <> '' AND student_number = ?) OR (? <> '' AND national_id = ?)) LIMIT 1`)
      .get(d.section_id, d.student_number, d.student_number, d.national_id, d.national_id) as
      { student_number: string; national_id: string } | undefined;
    if (duplicate) {
      const field = d.student_number && duplicate.student_number === d.student_number
        ? 'número de estudiante' : 'identificación';
      return NextResponse.json({ error: `Ya existe un estudiante con ese ${field} en esta sección.` }, { status: 409 });
    }
    const result = db.prepare(`INSERT INTO students
      (section_id, student_number, national_id, first_name, first_surname, second_surname,
       student_phone, student_email, guardian_name, guardian_phone, guardian_email, birth_date, address, notes)
      VALUES (@section_id, @student_number, @national_id, @first_name, @first_surname, @second_surname,
       @student_phone, @student_email, @guardian_name, @guardian_phone, @guardian_email, @birth_date, @address, @notes)`)
      .run(d);
    return NextResponse.json({ id: Number(result.lastInsertRowid), ...d }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'No se pudo guardar el estudiante.' }, { status: 500 });
  }
}
