import { NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';
import { asId, db } from '@/lib/db';

export const runtime = 'nodejs';

const templateName = 'BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA (6).xlsx';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = asId((await params).id);
  if (!id) return NextResponse.json({ error: 'Boleta no válida.' }, { status: 400 });

  const boleta = db.prepare(`SELECT b.*, st.first_name, st.first_surname, st.second_surname,
      st.national_id, st.student_number, st.guardian_name, st.guardian_phone, st.birth_date,
      sec.name AS section_name, sec.grade, sec.school_year
    FROM boletas b JOIN students st ON st.id=b.student_id
    JOIN sections sec ON sec.id=b.section_id WHERE b.id=?`).get(id) as Record<string, unknown> | undefined;
  if (!boleta) return NextResponse.json({ error: 'No encontré esa boleta.' }, { status: 404 });

  const templatePath = path.join(process.cwd(), 'templates', templateName);
  if (!fs.existsSync(templatePath)) return NextResponse.json({ error: 'No se encontró la plantilla Excel.' }, { status: 500 });

  try {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.readFile(templatePath);
    const alertCodes = (db.prepare('SELECT alert_code FROM boleta_alerts WHERE boleta_id=? ORDER BY alert_code').all(id) as { alert_code: number }[]).map(row => row.alert_code);
    const alertSet = new Set(alertCodes);
    const actions = db.prepare('SELECT * FROM action_plans WHERE boleta_id=? ORDER BY id').all(id) as Record<string, unknown>[];
    const contacts = db.prepare('SELECT * FROM family_contacts WHERE boleta_id=? ORDER BY id').all(id) as Record<string, unknown>[];
    const surnames = [boleta.first_surname, boleta.second_surname].filter(Boolean).join(' ');
    const fullName = surnames ? `${surnames}, ${boleta.first_name || ''}` : String(boleta.first_name || '');
    const sheet = workbook.getWorksheet('2.BOLETA_III_CICLO_Y_EDUC__DIV_');
    if (sheet) {
      sheet.getCell('E2').value = fullName;
      sheet.getCell('J2').value = String(boleta.national_id || '');
      sheet.getCell('L2').value = '';
      sheet.getCell('E3').value = ageFromDate(String(boleta.birth_date || ''));
      sheet.getCell('J3').value = `${boleta.section_name || ''} ${boleta.grade || ''}`.trim();
      sheet.getCell('L3').value = String(boleta.registration_date || '');
      sheet.getCell('E4').value = String(boleta.guardian_name || '');
      sheet.getCell('K4').value = String(boleta.guardian_phone || '');
      sheet.getCell('E5').value = '';
      sheet.getCell('K5').value = '';
      for (let row = 16; row <= 75; row++) {
        const left = Number.parseInt(String(sheet.getCell(row, 2).value ?? ''), 10);
        const right = Number.parseInt(String(sheet.getCell(row, 9).value ?? ''), 10);
        if (Number.isInteger(left) && alertSet.has(left)) sheet.getCell(row, 7).value = 'X';
        if (Number.isInteger(right) && alertSet.has(right)) sheet.getCell(row, 14).value = 'X';
      }
    }

    const followup = workbook.getWorksheet('3.BOLETA_DE_SEGUIMIENTO');
    if (followup) {
      followup.getCell('D3').value = fullName;
      followup.getCell('D4').value = '';
      followup.getCell('D5').value = String(boleta.section_name || '');
      followup.getCell('L5').value = '';
      const statusRow: Record<string, number> = { Activada: 10, 'En proceso': 11, 'En espera': 12, Cerrada: 13, Eliminada: 14 };
      const row = statusRow[String(boleta.status || '')];
      if (row) followup.getCell(row, 2).value = 'X';
      followup.getCell('B17').value = String(boleta.observations || '');
      followup.getCell('F28').value = String(boleta.activation_date || '');
      followup.getCell('F29').value = String(boleta.closure_date || '');
    }

    const plan = workbook.getWorksheet('4.PLAN_DE_ATENCIÓN');
    if (plan) {
      plan.getCell('D3').value = fullName;
      plan.getCell('D4').value = String(boleta.national_id || '');
      plan.getCell('D5').value = String(boleta.section_name || '');
      plan.getCell('D6').value = String(boleta.guardian_phone || '');
      plan.getCell('D7').value = alertCodes.join(', ');
      let row = 12;
      for (const action of actions) {
        if (row > 15) break;
        plan.getCell(`A${row}`).value = String(action.action || '');
        plan.getCell(`C${row}`).value = String(action.start_date || '');
        plan.getCell(`D${row}`).value = String(action.end_date || '');
        plan.getCell(`E${row}`).value = String(action.responsible || '');
        plan.getCell(`F${row}`).value = String(action.notes || '');
        row++;
      }
      const referred = actions.map(action => action.referred_institution).filter(Boolean).join(', ');
      if (referred) plan.getCell('D16').value = referred;
      let contactRow = 21;
      for (const contact of contacts) {
        if (contactRow > 25) break;
        plan.getCell(`A${contactRow}`).value = String(contact.contact_date || '');
        plan.getCell(`C${contactRow}`).value = String(contact.channel || '');
        plan.getCell(`D${contactRow}`).value = String(contact.person || '');
        plan.getCell(`E${contactRow}`).value = String(contact.notes || '');
        contactRow++;
      }
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const slug = fullName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48) || `estudiante_${boleta.student_id}`;
    const date = String(boleta.registration_date || new Date().toISOString().slice(0, 10));
    const fileName = `ATO_${slug}_${date}.xlsx`;
    return new NextResponse(Buffer.from(buffer), { status: 200, headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Cache-Control': 'no-store',
    } });
  } catch (error) {
    console.error('[GET /api/boletas/:id/excel]', error);
    return NextResponse.json({ error: 'No se pudo preparar el Excel de esta boleta.' }, { status: 500 });
  }
}

function ageFromDate(value: string) {
  if (!value) return '';
  const birth = new Date(`${value}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return '';
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  if (now.getMonth() < birth.getMonth() || (now.getMonth() === birth.getMonth() && now.getDate() < birth.getDate())) age--;
  return age >= 0 && age < 120 ? age : '';
}
