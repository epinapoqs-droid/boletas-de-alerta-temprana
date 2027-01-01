// @skill: administrar-cuentas
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docentesDelColegio, requireAdmin, usuariosPorCorreo } from '@/lib/admin';
import { CLAVE_ENTREGADA, contrasenaInicial } from '@/lib/clave-inicial';
import { errorJson } from '@/lib/session';

const schema = z.object({
  docente_ids: z.array(z.uuid()).min(1, 'Elige al menos un docente.').max(500),
  // 'azar' = tres palabras y cuatro números al azar · 'manual' = la contraseña que escribe el admin (solo para un docente)
  modo: z.enum(['azar', 'manual']).default('azar'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(72).optional(),
});

// Crea la cuenta (si no existe) o cambia la contraseña de los docentes elegidos.
// La persona tiene que cambiarla al entrar. Devuelve las contraseñas UNA vez, para entregarlas; no se guardan en ningún lado.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const { docente_ids, modo, password } = parsed.data;
  if (modo === 'manual' && (!password || docente_ids.length !== 1)) {
    return NextResponse.json({ error: 'La contraseña escrita a mano es para un solo docente.' }, { status: 400 });
  }
  const s = await requireAdmin();
  if (s.error) return s.error;
  try {
    const docentes = (await docentesDelColegio(s.supabase, s.docente.institucion_id)).filter(d => docente_ids.includes(d.id));
    if (!docentes.length) return NextResponse.json({ error: 'Esos docentes no son de tu colegio.' }, { status: 404 });
    const cuentas = await usuariosPorCorreo(s.admin);
    const resultado = [];
    for (const d of docentes) {
      const pass = modo === 'manual' ? password! : contrasenaInicial();
      const existente = cuentas.get(d.correo.toLowerCase());
      const r = existente
        ? await s.admin.auth.admin.updateUserById(existente.id, { password: pass, app_metadata: CLAVE_ENTREGADA })
        : await s.admin.auth.admin.createUser({ email: d.correo.toLowerCase(), password: pass, email_confirm: true, app_metadata: CLAVE_ENTREGADA });
      resultado.push({
        id_externo: d.id_externo, nombre: d.nombre_completo, correo: d.correo,
        password: r.error ? null : pass, accion: r.error ? `error: ${r.error.message}` : existente ? 'contraseña cambiada' : 'cuenta creada',
      });
    }
    return NextResponse.json(resultado);
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
