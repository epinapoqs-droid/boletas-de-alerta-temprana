import { NextResponse } from 'next/server';
import { z } from 'zod';
import { docentesDelColegio, estaBloqueado, requireAdmin, usuariosPorCorreo } from '@/lib/admin';
import { CLAVE_ENTREGADA, contrasenaInicial } from '@/lib/clave-inicial';
import { errorJson } from '@/lib/session';

// Lista de docentes del colegio con el estado de su cuenta.
export async function GET() {
  const s = await requireAdmin();
  if (s.error) return s.error;
  try {
    const [docentes, cuentas, secciones] = await Promise.all([
      docentesDelColegio(s.supabase, s.docente.institucion_id),
      usuariosPorCorreo(s.admin),
      s.supabase.from('secciones').select('nombre, docente_guia_id').eq('institucion_id', s.docente.institucion_id),
    ]);
    const guia = new Map<string, string[]>();
    for (const x of secciones.data ?? []) if (x.docente_guia_id) guia.set(x.docente_guia_id, [...(guia.get(x.docente_guia_id) ?? []), x.nombre]);
    return NextResponse.json(docentes.map(d => {
      const c = cuentas.get(d.correo.toLowerCase());
      return {
        id: d.id, id_externo: d.id_externo, nombre: d.nombre_completo || `${d.nombre} ${d.apellido1} ${d.apellido2}`.trim(),
        correo: d.correo, es_admin: d.es_admin, puede_crear_estudiantes: d.puede_crear_estudiantes, puede_ver_historial_ato: d.puede_ver_historial_ato, puede_respaldar: d.puede_respaldar, es_auxiliar: d.es_auxiliar, tipo_personal: d.tipo_personal ?? 'docente', secciones: (guia.get(d.id) ?? []).join(', '),
        tiene_cuenta: !!c, ultimo_ingreso: c?.last_sign_in_at ?? null, bloqueado: c ? estaBloqueado(c.banned_until) : false,
        es_yo: d.id === s.docente.id,
      };
    }));
  } catch (e) {
    return errorJson(e as { code?: string });
  }
}

const nuevoSchema = z.object({
  nombre: z.string().trim().min(1, 'Escribe el nombre.').max(80),
  apellido1: z.string().trim().min(1, 'Escribe el primer apellido.').max(80),
  apellido2: z.string().trim().max(80).default(''),
  correo: z.email('Correo no válido.').transform(c => c.trim().toLowerCase()),
});

// Agrega un docente que no venía en la base escolar y le crea la cuenta con una contraseña al azar.
export async function POST(request: Request) {
  const parsed = nuevoSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const s = await requireAdmin();
  if (s.error) return s.error;
  const d = parsed.data;
  const idExterno = `DOC-WEB-${Date.now().toString(36).toUpperCase()}`;
  const { data: fila, error } = await s.supabase.from('docentes').insert({
    institucion_id: s.docente.institucion_id, id_externo: idExterno, nombre: d.nombre, apellido1: d.apellido1, apellido2: d.apellido2,
    nombre_completo: [d.nombre, d.apellido1, d.apellido2].filter(Boolean).join(' '), correo: d.correo, rol: 'docente',
  }).select('id, id_externo, nombre_completo, correo').single();
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'Ya hay un docente con ese correo en el colegio.' }, { status: 409 });
    return errorJson(error);
  }
  const password = contrasenaInicial();
  const { error: e2 } = await s.admin.auth.admin.createUser({ email: d.correo, password, email_confirm: true, app_metadata: CLAVE_ENTREGADA });
  if (e2 && !/already|registered|exists/i.test(e2.message)) {
    return NextResponse.json({ error: `Docente agregado, pero no se pudo crear la cuenta: ${e2.message}` }, { status: 502 });
  }
  return NextResponse.json({ id_externo: fila.id_externo, nombre: fila.nombre_completo, correo: fila.correo, password: e2 ? null : password, accion: e2 ? 'ya tenía cuenta' : 'creada' }, { status: 201 });
}
