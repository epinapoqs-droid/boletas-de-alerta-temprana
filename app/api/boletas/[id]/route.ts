import { NextResponse } from 'next/server';
import { asId, db } from '@/lib/db';
import { boletaSchema } from '@/lib/boleta-schema';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Boleta no válida.' }, { status: 400 });
  const boleta = db.prepare(`SELECT b.*, st.first_name, st.first_surname, st.second_surname, st.student_number,
    st.national_id, st.student_phone, st.guardian_name, st.guardian_phone,
    s.name AS section_name, s.grade, s.school_year
    FROM boletas b JOIN students st ON st.id=b.student_id JOIN sections s ON s.id=b.section_id WHERE b.id=?`).get(id);
  if (!boleta) return NextResponse.json({ error: 'No encontré esa boleta.' }, { status: 404 });
  const alert_codes = (db.prepare('SELECT alert_code FROM boleta_alerts WHERE boleta_id=? ORDER BY alert_code').all(id) as { alert_code: number }[]).map(row => row.alert_code);
  const actions = db.prepare('SELECT action, start_date, end_date, responsible, notes, referred_institution FROM action_plans WHERE boleta_id=? ORDER BY id').all(id);
  const contacts = db.prepare('SELECT contact_date, channel, person, notes FROM family_contacts WHERE boleta_id=? ORDER BY id').all(id);
  return NextResponse.json({ ...boleta, alert_codes, actions, contacts });
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Boleta no válida.' }, { status: 400 });
  const parsed = boletaSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos de la boleta.' }, { status: 400 });
  const d = parsed.data;
  const student = db.prepare('SELECT section_id FROM students WHERE id=?').get(d.student_id) as { section_id: number } | undefined;
  if (!student || student.section_id !== d.section_id) return NextResponse.json({ error: 'El estudiante no pertenece a la sección seleccionada.' }, { status: 400 });
  const update = db.transaction(() => {
    db.prepare(`UPDATE boletas SET section_id=?, student_id=?, registration_date=?, status=?, observations=?,
      activation_date=?, closure_date=?, updated_at=datetime('now') WHERE id=?`)
      .run(d.section_id, d.student_id, d.registration_date, d.status, d.observations, d.activation_date, d.closure_date, id);
    db.prepare('DELETE FROM boleta_alerts WHERE boleta_id=?').run(id);
    db.prepare('DELETE FROM action_plans WHERE boleta_id=?').run(id);
    db.prepare('DELETE FROM family_contacts WHERE boleta_id=?').run(id);
    const alert = db.prepare('INSERT INTO boleta_alerts (boleta_id, alert_code) VALUES (?, ?)');
    d.alert_codes.forEach(code => alert.run(id, code));
    const action = db.prepare(`INSERT INTO action_plans (boleta_id, action, start_date, end_date, responsible, notes, referred_institution)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    d.actions.forEach(row => action.run(id, row.action, row.start_date, row.end_date, row.responsible, row.notes, row.referred_institution));
    const contact = db.prepare('INSERT INTO family_contacts (boleta_id, contact_date, channel, person, notes) VALUES (?, ?, ?, ?, ?)');
    d.contacts.forEach(row => contact.run(id, row.contact_date, row.channel, row.person, row.notes));
  });
  update();
  return NextResponse.json({ id, success: true });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Boleta no válida.' }, { status: 400 });
  db.prepare('DELETE FROM boletas WHERE id=?').run(id);
  return NextResponse.json({ success: true });
}
