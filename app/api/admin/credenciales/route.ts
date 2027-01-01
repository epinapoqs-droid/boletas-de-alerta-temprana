// @skill: administrar-cuentas
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, requireGestor } from '@/lib/admin';

export const runtime = 'nodejs';

const schema = z.array(z.object({
  id_externo: z.string().max(40), nombre: z.string().max(200), correo: z.string().max(200),
  password: z.string().max(72).nullable(), accion: z.string().max(200),
})).min(1).max(500);

// Arma un Excel con las credenciales que el panel acaba de mostrar (no se guardan en el servidor).
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  // ?tipo=familia: credenciales de encargados (las pueden pedir el admin y los auxiliares).
  const familia = new URL(request.url).searchParams.get('tipo') === 'familia';
  const s = familia ? await requireGestor() : await requireAdmin();
  if (s.error) return s.error;
  const ExcelJS = (await import('exceljs')).default;
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Credenciales');
  hoja.columns = [
    { header: familia ? 'Sección' : 'Código', key: 'id_externo', width: 14 },
    { header: familia ? 'Encargado' : 'Docente', key: 'nombre', width: 34 },
    { header: familia ? 'Usuario (cédula)' : 'Usuario (correo)', key: 'correo', width: 38 },
    { header: 'Contraseña', key: 'password', width: 30 },
    { header: 'Resultado', key: 'accion', width: 24 },
  ];
  hoja.getRow(1).font = { bold: true };
  parsed.data.forEach(r => hoja.addRow({ ...r, password: r.password ?? '' }));
  hoja.addRow({});
  hoja.addRow({ nombre: familia
    ? 'Entrar en https://boletas-ato.vercel.app → pestaña «Familia» → cédula (solo números) y contraseña. La primera vez, la app pide elegir una propia.'
    : 'Entrar en https://boletas-ato.vercel.app · La primera vez, la app pide elegir una contraseña propia.' });
  const buffer = await libro.xlsx.writeBuffer();
  const fecha = new Date().toISOString().slice(0, 10);
  return new NextResponse(Buffer.from(buffer), { status: 200, headers: {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="credenciales_${familia ? 'familias' : 'docentes'}_${fecha}.xlsx"`,
    'Cache-Control': 'no-store',
  } });
}
