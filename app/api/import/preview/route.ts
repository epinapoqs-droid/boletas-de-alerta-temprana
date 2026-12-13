import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { suggestMapping } from '@/lib/import-map';

export const runtime = 'nodejs';
export const maxDuration = 30;

function cellText(value: ExcelJS.CellValue | undefined) {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value && value.result !== undefined) return String(value.result).trim();
    if ('richText' in value && Array.isArray(value.richText)) return value.richText.map(part => part.text).join('').trim();
  }
  return String(value).trim();
}

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) return NextResponse.json({ error: 'Selecciona un archivo Excel.' }, { status: 400 });
  if (!file.name.toLowerCase().endsWith('.xlsx')) return NextResponse.json({ error: 'Por ahora se admite Excel .xlsx.' }, { status: 400 });
  if (file.size > 12 * 1024 * 1024) return NextResponse.json({ error: 'El archivo supera el límite de 12 MB.' }, { status: 413 });

  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await file.arrayBuffer());
    const sheet = workbook.worksheets[0];
    if (!sheet) return NextResponse.json({ error: 'El archivo no contiene hojas.' }, { status: 400 });

    let headerNumber = 0;
    let headers: string[] = [];
    let best = 0;
    for (let rowNumber = 1; rowNumber <= Math.min(sheet.rowCount, 15); rowNumber++) {
      const values = sheet.getRow(rowNumber).values as ExcelJS.CellValue[];
      const candidate = values.slice(1).map(cellText);
      const mapped = Object.values(suggestMapping(candidate)).filter(index => index >= 0).length;
      if (mapped > best && candidate.some(Boolean)) { best = mapped; headerNumber = rowNumber; headers = candidate; }
    }
    if (!headerNumber || best < 1) return NextResponse.json({ error: 'No encontré encabezados reconocibles en las primeras 15 filas.' }, { status: 400 });

    const rows: string[][] = [];
    for (let rowNumber = headerNumber + 1; rowNumber <= sheet.rowCount && rows.length < 2000; rowNumber++) {
      const row = sheet.getRow(rowNumber);
      const values = headers.map((_header, index) => cellText(row.getCell(index + 1).value));
      if (values.some(Boolean)) rows.push(values);
    }
    return NextResponse.json({ fileName: file.name, sheetName: sheet.name, headers, rows, mapping: suggestMapping(headers), rowCount: rows.length, truncated: sheet.rowCount - headerNumber - rows.length > 0 });
  } catch (error) {
    console.error('[import preview]', error);
    return NextResponse.json({ error: 'No pude leer el Excel. Guarda una copia como .xlsx e inténtalo de nuevo.' }, { status: 400 });
  }
}
