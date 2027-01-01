// @skill: administrar-cuentas
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CLAVE_PROPIA, debeCambiarClave } from '@/lib/clave-inicial';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

const schema = z.object({
  nueva: z.string().min(8, 'Usa al menos 8 caracteres.').max(72, 'Usa 72 caracteres o menos.')
    .refine(c => !/^[a-z]+\d{3}$/i.test(c), 'Esa contraseña es fácil de adivinar. Usa varias palabras, o más números.'),
});
const fallo = (error: string, status: number) => NextResponse.json({ error }, { status });

// Cada quien (docente o familia) cambia su propia contraseña. Si era la que le entregaron, quita la marca
// que le impide usar el resto de la app. La marca se quita después de que Supabase acepta la nueva.
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fallo(parsed.error.issues[0]?.message || 'Revisa los datos.', 400);
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fallo('Tu sesión terminó. Vuelve a entrar.', 401);

  const entregada = debeCambiarClave(user.app_metadata);
  let admin: ReturnType<typeof createAdminClient> | null = null;
  if (entregada) {
    try { admin = createAdminClient(); } catch (e) {
      console.error('[cuenta]', e);
      return fallo('No se pudo cambiar la contraseña. Avisa al administrador del colegio.', 503);
    }
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.nueva });
  if (error?.code === 'same_password') return fallo('La nueva contraseña debe ser distinta de la actual.', 400);
  if (error?.code === 'weak_password') return fallo('Esa contraseña es fácil de adivinar. Prueba con otra más larga.', 400);
  if (error) {
    console.error('[cuenta]', error.code, error.message);
    return fallo('No se pudo cambiar la contraseña. Vuelve a entrar e intenta de nuevo.', 400);
  }

  if (admin) {
    const quitar = () => admin.auth.admin.updateUserById(user.id, { app_metadata: CLAVE_PROPIA });
    let r = await quitar();
    if (r.error) r = await quitar();
    if (r.error) {
      console.error('[cuenta]', r.error.code, r.error.message);
      return fallo('Tu contraseña sí cambió, pero falta un paso. Espera un minuto y elige otra distinta para terminar.', 503);
    }
    // La sesión guarda una copia de la marca: se renueva para que la app se abra de una vez.
    await supabase.auth.refreshSession();
  }
  return NextResponse.json({ success: true });
}
