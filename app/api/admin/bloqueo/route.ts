// @skill: administrar-cuentas
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docentesDelColegio, requireAdmin, usuariosPorCorreo } from '@/lib/admin';
import { errorJson } from '@/lib/session';

const schema = z.object({ docente_id: z.uuid(), bloquear: z.boolean() });

// Bloquea o desbloquea la entrada de un docente (no borra nada).
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: 'Datos no válidos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  if (parsed.data.docente_id === s.docente.id) return NextResponse.json({ error: 'No puedes bloquear tu propia cuenta.' }, { status: 400 });
  try {
    const d = (await docentesDelColegio(s.supabase, s.docente.institucion_id)).find(x => x.id === parsed.data.docente_id);
    if (!d) return NextResponse.json({ error: 'Ese docente no es de tu colegio.' }, { status: 404 });
    const cuenta = (await usuariosPorCorreo(s.admin)).get(d.correo.toLowerCase());
    if (!cuenta) return NextResponse.json({ error: 'Ese docente todavía no tiene cuenta.' }, { status: 404 });
    const { error } = await s.admin.auth.admin.updateUserById(cuenta.id, { ban_duration: parsed.data.bloquear ? '876000h' : 'none' });
    if (error) return NextResponse.json({ error: error.message }, { status: 502 });
    return NextResponse.json({ success: true });
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
