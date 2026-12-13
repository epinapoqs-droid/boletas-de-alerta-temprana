import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';

export const runtime = 'nodejs';

const sectionSchema = z.object({
  name: z.string().trim().min(1, 'Indica el nombre de la sección.').max(80),
  grade: z.string().trim().max(50).default(''),
  school_year: z.string().trim().max(12).default(''),
});

export async function GET() {
  const sections = db.prepare(`
    SELECT s.*, COUNT(DISTINCT st.id) AS student_count,
           COUNT(DISTINCT b.id) AS boleta_count
    FROM sections s
    LEFT JOIN students st ON st.section_id = s.id
    LEFT JOIN boletas b ON b.section_id = s.id
    GROUP BY s.id
    ORDER BY s.school_year DESC, s.grade, s.name
  `).all();
  return NextResponse.json(sections);
}

export async function POST(request: Request) {
  const parsed = sectionSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  try {
    const result = db.prepare('INSERT INTO sections (name, grade, school_year) VALUES (?, ?, ?)')
      .run(parsed.data.name, parsed.data.grade, parsed.data.school_year);
    return NextResponse.json({ id: Number(result.lastInsertRowid), ...parsed.data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: 'Ya existe una sección con ese nombre, nivel y año.' }, { status: 409 });
  }
}
