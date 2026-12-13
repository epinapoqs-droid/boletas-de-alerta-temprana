import { NextResponse } from 'next/server';
import { z } from 'zod';
import { asId, db } from '@/lib/db';

export const runtime = 'nodejs';

const studentSchema = z.object({
  section_id: z.number().int().positive(), student_number: z.string().trim().max(40).default(''),
  national_id: z.string().trim().max(40).default(''), first_name: z.string().trim().min(1).max(100),
  first_surname: z.string().trim().max(100).default(''), second_surname: z.string().trim().max(100).default(''),
  student_phone: z.string().trim().max(40).default(''), student_email: z.string().trim().max(160).default(''),
  guardian_name: z.string().trim().max(160).default(''), guardian_phone: z.string().trim().max(40).default(''),
  guardian_email: z.string().trim().max(160).default(''), birth_date: z.string().trim().max(20).default(''),
  address: z.string().trim().max(300).default(''), notes: z.string().trim().max(1000).default(''),
});

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Estudiante no válido.' }, { status: 400 });
  const parsed = studentSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  const d = parsed.data;
  db.prepare(`UPDATE students SET section_id=@section_id, student_number=@student_number, national_id=@national_id,
    first_name=@first_name, first_surname=@first_surname, second_surname=@second_surname,
    student_phone=@student_phone, student_email=@student_email, guardian_name=@guardian_name,
    guardian_phone=@guardian_phone, guardian_email=@guardian_email, birth_date=@birth_date,
    address=@address, notes=@notes, updated_at=datetime('now') WHERE id=@id`).run({ ...d, id });
  return NextResponse.json({ id, ...d });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Estudiante no válido.' }, { status: 400 });
  const hasBoletas = db.prepare('SELECT 1 FROM boletas WHERE student_id = ? LIMIT 1').get(id);
  if (hasBoletas) return NextResponse.json({ error: 'Este estudiante tiene boletas asociadas; no se puede eliminar.' }, { status: 409 });
  db.prepare('DELETE FROM students WHERE id = ?').run(id);
  return NextResponse.json({ success: true });
}
