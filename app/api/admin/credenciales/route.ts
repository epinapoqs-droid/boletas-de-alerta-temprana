import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/admin';

export const runtime = 'nodejs';

const schema = z.array(z.object({
  id_externo: z.string().max(40), nombre: z.string().max(200), correo: z.string().max(200),
  password: z.string().max(72).nullable(), accion: z.string().max(200),
})).min(1).max(500);

// Arma un Excel con las credenciales que el panel acaba de mostrar (no se guardan en el servidor).
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  const ExcelJS = (await import('exceljs')).default;
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Credenciales');
  hoja.columns = [
    { header: 'Código', key: 'id_externo', width: 14 },
    { header: 'Docente', key: 'nombre', width: 34 },
    { header: 'Usuario (correo)', key: 'correo', width: 38 },
    { header: 'Contraseña', key: 'password', width: 18 },
    { header: 'Resultado', key: 'accion', width: 24 },
  ];
  hoja.getRow(1).font = { bold: true };
  parsed.data.forEach(r => hoja.addRow({ ...r, password: r.password ?? '' }));
  hoja.addRow({});
  hoja.addRow({ nombre: 'Entrar en https://boletas-ato.vercel.app · Cambiar la contraseña en "Mi contraseña".' });
  const buffer = await libro.xlsx.writeBuffer();
  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(Buffer.from(buffer), { status: 200, headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="credenciales_docentes_${fecha}.xlsx"`,
    'Cache-Control': 'no-store',
  } });
}
