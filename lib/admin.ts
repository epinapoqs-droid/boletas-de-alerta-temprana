// @skill: administrar-cuentas
import { randomInt } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { requireDocente, todas } from '@/lib/session';

// Solo deja pasar a un docente con es_admin. Devuelve su sesión (RLS) y el cliente admin.
export async function requireAdmin() {
  const s = await requireDocente();
  if (s.error) return { error: s.error } as const;
  if (!s.docente.es_admin) {
    return { error: NextResponse.json({ error: 'Solo el administrador del colegio puede hacer esto.' }, { status: 403 }) } as const;
  }
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (e) {
    console.error('[admin]', e);
    return { error: NextResponse.json({ error: 'El servidor todavía no tiene la clave secreta de Supabase. Revisa la configuración en Vercel.', code: 'SIN_CLAVE' }, { status: 503 }) } as const;
  }
  return { supabase: s.supabase, docente: s.docente, admin } as const;
}

// Deja pasar al administrador o a un docente auxiliar (encargados de familia).
export async function requireGestor() {
  const s = await requireDocente();
  if (s.error) return { error: s.error } as const;
  let gestor = s.docente.es_admin;
  if (!gestor) {
    const { data } = await s.supabase.from('docentes').select('es_auxiliar').eq('id', s.docente.id).maybeSingle();
    gestor = !!(data as { es_auxiliar?: boolean } | null)?.es_auxiliar;
  }
  if (!gestor) {
    return { error: NextResponse.json({ error: 'Solo el administrador y los auxiliares administran las cuentas de las familias.' }, { status: 403 }) } as const;
  }
  let admin: ReturnType<typeof createAdminClient>;
  try {
    admin = createAdminClient();
  } catch (e) {
    console.error('[admin]', e);
    return { error: NextResponse.json({ error: 'El servidor todavía no tiene la clave secreta de Supabase. Revisa la configuración en Vercel.', code: 'SIN_CLAVE' }, { status: 503 }) } as const;
  }
  return { supabase: s.supabase, docente: s.docente, admin } as const;
}

export type DocenteFila = {
  id: string; id_externo: string; nombre: string; apellido1: string; apellido2: string;
  nombre_completo: string; correo: string; es_admin: boolean; puede_crear_estudiantes: boolean; puede_ver_historial_ato: boolean; puede_respaldar: boolean; es_auxiliar: boolean; tipo_personal?: string; estado: string; auth_user_id: string | null;
};

// Docentes del colegio del administrador. Se leen con la sesión (RLS), así el admin
// nunca puede tocar docentes de otro colegio aunque mande otros ids.
export async function docentesDelColegio(supabase: Awaited<ReturnType<typeof requireDocente>>['supabase'], institucionId: string) {
  if (!supabase) return [];
  return todas<DocenteFila>((a, b) => supabase.from('docentes')
    .select('id, id_externo, nombre, apellido1, apellido2, nombre_completo, correo, es_admin, puede_crear_estudiantes, puede_ver_historial_ato, puede_respaldar, es_auxiliar, tipo_personal, estado, auth_user_id')
    .eq('institucion_id', institucionId)
    .order('apellido1').order('nombre')
    .range(a, b));
}

// Usuarios de Supabase Auth por correo (en minúsculas), paginando de 1000 en 1000.
export async function usuariosPorCorreo(admin: ReturnType<typeof createAdminClient>) {
  const mapa = new Map<string, { id: string; last_sign_in_at: string | null; banned_until: string | null }>();
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    for (const u of data.users) {
      if (u.email) mapa.set(u.email.toLowerCase(), { id: u.id, last_sign_in_at: u.last_sign_in_at ?? null, banned_until: (u as { banned_until?: string | null }).banned_until ?? null });
    }
    if (data.users.length < 1000) return mapa;
  }
}

// Contraseña que eligió el colegio: primer nombre + inicial del primer apellido + 3 números al azar,
// en minúsculas, sin tildes ni espacios. Ej.: Carlos Elizondo → carlose482.
// Los números salen de node:crypto (randomInt), distintos para cada docente y cada vez que se restablece.
// Es predecible: cada docente puede cambiarla desde "Mi contraseña".
export function contrasenaPatron(nombre: string, apellido1: string, relleno = 'docente') {
  const limpio = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const primer = limpio((nombre || '').trim().split(/\s+/)[0] ?? '');
  const inicial = limpio(apellido1 || '').slice(0, 1);
  const numeros = String(randomInt(0, 1000)).padStart(3, '0');
  const base = `${primer}${inicial}${numeros}`;
  return base.length >= 6 ? base : `${base}${relleno}`;
}

export const estaBloqueado = (bannedUntil: string | null) => !!bannedUntil && Date.parse(bannedUntil) > Date.now();
