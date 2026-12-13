import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { boletaSchema } from '@/lib/boleta-schema';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const sectionId = Number(request.nextUrl.searchParams.get('sectionId') || 0);
  const query = (request.nextUrl.searchParams.get('q') || '').trim();
  let sql = `SELECT b.id, b.registration_date, b.status, b.observations, b.created_at,
      st.id AS student_id, st.first_name, st.first_surname, st.second_surname, st.student_number,
      s.id AS section_id, s.name AS section_name, s.grade, s.school_year,
      COUNT(DISTINCT ba.id) AS alert_count
    FROM boletas b JOIN students st ON st.id = b.student_id
    JOIN sections s ON s.id = b.section_id
    LEFT JOIN boleta_alerts ba ON ba.boleta_id = b.id WHERE 1=1`;
  const params: (string | number)[] = [];
  if (sectionId > 0) { sql += ' AND b.section_id = ?'; params.push(sectionId); }
  if (query) {
    const pattern = `%${query}%`;
    sql += ` AND (st.first_name LIKE ? OR st.first_surname LIKE ? OR st.second_surname LIKE ? OR st.student_number LIKE ?)`;
    params.push(pattern, pattern, pattern, pattern);
  }
  sql += ' GROUP BY b.id ORDER BY b.registration_date DESC, b.id DESC LIMIT 500';
  return NextResponse.json(db.prepare(sql).all(...params));
}

function saveChildren(boletaId: number, codes: number[], actions: ReturnType<typeof boletaSchema.parse>['actions'], contacts: ReturnType<typeof boletaSchema.parse>['contacts']) {
  const alert = db.prepare('INSERT INTO boleta_alerts (boleta_id, alert_code) VALUES (?, ?)');
  const action = db.prepare(`INSERT INTO action_plans
    (boleta_id, action, start_date, end_date, responsible, notes, referred_institution)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const contact = db.prepare(`INSERT INTO family_contacts (boleta_id, contact_date, channel, person, notes)
    VALUES (?, ?, ?, ?, ?)`);
  codes.forEach(code => alert.run(boletaId, code));
  actions.forEach(row => action.run(boletaId, row.action, row.start_date, row.end_date, row.responsible, row.notes, row.referred_institution));
  contacts.forEach(row => contact.run(boletaId, row.contact_date, row.channel, row.person, row.notes));
}

export async function POST(request: Request) {
  const parsed = boletaSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos de la boleta.' }, { status: 400 });
  const d = parsed.data;
  const student = db.prepare('SELECT section_id FROM students WHERE id = ?').get(d.student_id) as { section_id: number } | undefined;
  if (!student || student.section_id !== d.section_id) return NextResponse.json({ error: 'El estudiante no pertenece a la sección seleccionada.' }, { status: 400 });
  const create = db.transaction(() => {
    const result = db.prepare(`INSERT INTO boletas
      (section_id, student_id, registration_date, status, observations, activation_date, closure_date)
      VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .run(d.section_id, d.student_id, d.registration_date, d.status, d.observations, d.activation_date, d.closure_date);
    const id = Number(result.lastInsertRowid);
    saveChildren(id, d.alert_codes, d.actions, d.contacts);
    return id;
  });
  return NextResponse.json({ id: create(), success: true }, { status: 201 });
}
