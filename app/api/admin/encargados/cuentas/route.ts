// @skill: administrar-cuentas
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireGestor, usuariosPorCorreo } from '@/lib/admin';
import { CLAVE_ENTREGADA, contrasenaInicial } from '@/lib/clave-inicial';
import { errorJson, todas } from '@/lib/session';

const schema = z.object({
  encargado_ids: z.array(z.uuid()).min(1, 'Elige al menos un encargado.').max(500),
  // 'azar' = tres palabras y cuatro números al azar · 'manual' = la que se escribe (un solo encargado)
  modo: z.enum(['azar', 'manual']).default('azar'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.').max(72).optional(),
});

type Fila = { id: string; cedula: string; nombre: string; apellido1: string; nombre_completo: string; correo_login: string; auth_user_id: string | null; estado: string;
  encargado_estudiante: { hasta: string | null; estudiantes: { matriculas: { vigente: boolean; secciones: { nombre: string } | null }[] } | null }[] };

// Crea la cuenta de la familia (usuario = correo interno <cédula>@familia.boletas-ato.invalid) o le pone
// contraseña nueva, que tiene que cambiar al entrar. Devuelve las contraseñas UNA vez para entregarlas; no se guardan en ningún lado.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const { encargado_ids, modo, password } = parsed.data;
  if (modo === 'manual' && (!password || encargado_ids.length !== 1)) {
    return NextResponse.json({ error: 'La contraseña escrita a mano es para un solo encargado.' }, { status: 400 });
  }
  const s = await requireGestor();
  if (s.error) return s.error;
  try {
    // Se leen con la sesión (RLS): solo encargados del colegio de quien llama.
    const filas = (await todas<Fila>((a, b) => s.supabase.from('encargados')
      .select('id, cedula, nombre, apellido1, nombre_completo, correo_login, auth_user_id, estado, encargado_estudiante(hasta, estudiantes(matriculas(vigente, secciones(nombre))))')
      .eq('institucion_id', s.docente.institucion_id).in('id', encargado_ids).range(a, b)));
    if (!filas.length) return NextResponse.json({ error: 'Esos encargados no son de tu colegio.' }, { status: 404 });
    const cuentas = await usuariosPorCorreo(s.admin);
    const resultado = [];
    for (const e of filas) {
      const secciones = [...new Set(e.encargado_estudiante.filter(v => !v.hasta)
        .flatMap(v => v.estudiantes?.matriculas.filter(m => m.vigente).map(m => m.secciones?.nombre ?? '') ?? []).filter(Boolean))].join(', ');
      if (e.estado !== 'active') { resultado.push({ id_externo: secciones, nombre: e.nombre_completo, correo: e.cedula, password: null, accion: 'cuenta desactivada: actívala primero' }); continue; }
      const pass = modo === 'manual' ? password! : contrasenaInicial();
      const existente = cuentas.get(e.correo_login.toLowerCase());
      const r = existente
        ? await s.admin.auth.admin.updateUserById(existente.id, { password: pass, app_metadata: CLAVE_ENTREGADA })
        : await s.admin.auth.admin.createUser({ email: e.correo_login.toLowerCase(), password: pass, email_confirm: true, user_metadata: { tipo: 'familia' }, app_metadata: CLAVE_ENTREGADA });
      // Cuenta que ya existía pero no está vinculada (pasa tras restaurar un respaldo): se avisa.
      const sinVincular = !r.error && !!existente && e.auth_user_id !== existente.id;
      resultado.push({
        id_externo: secciones, nombre: e.nombre_completo, correo: e.cedula,
        password: r.error ? null : pass, accion: r.error ? `error: ${r.error.message}` : sinVincular ? 'contraseña cambiada · cuenta sin vincular: avisar al administrador' : existente ? 'contraseña cambiada' : 'cuenta creada',
      });
    }
    return NextResponse.json(resultado);
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}
