import { NextResponse } from 'next/server';
import { asId, db } from '@/lib/db';

export const runtime = 'nodejs';

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Sección no válida.' }, { status: 400 });
  const counts = db.prepare(`
    SELECT (SELECT COUNT(*) FROM students WHERE section_id = ?) AS students,
           (SELECT COUNT(*) FROM boletas WHERE section_id = ?) AS boletas
  `).get(id, id) as { students: number; boletas: number };
  if (counts.students || counts.boletas) {
    return NextResponse.json({ error: 'La sección contiene estudiantes o boletas y no se puede eliminar.' }, { status: 409 });
  }
  db.prepare('DELETE FROM sections WHERE id = ?').run(id);
  return NextResponse.json({ success: true });
}
