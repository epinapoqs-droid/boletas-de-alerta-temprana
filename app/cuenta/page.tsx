import { debeCambiarClave } from '@/lib/clave-inicial';
import { createClient } from '@/lib/supabase/server';
import CuentaForm from './cuenta-form';

// El servidor lee de la sesión si la contraseña es la entregada, para mostrar el aviso correcto.
export default async function CuentaPage() {
  const { data } = await (await createClient()).auth.getClaims();
  return <CuentaForm obligatoria={debeCambiarClave(data?.claims?.app_metadata)} />;
}
