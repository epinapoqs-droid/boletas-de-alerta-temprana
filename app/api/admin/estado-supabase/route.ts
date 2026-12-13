import { NextResponse } from 'next/server';
import { requireDocente } from '@/lib/session';

// ESTADO DE SUPABASE: comprueba la conexión con consultas de SOLO LECTURA (SELECT).
// - Solo el administrador (docentes.es_admin). Cualquier otro recibe 403; sin sesión, 401.
// - Usa la sesión del admin (clave pública + cookies), nunca la clave secreta: RLS aplica igual que en el resto de la app.
// - Ninguna consulta escribe: una fila con LIMIT 1 o un conteo con head:true (petición HEAD, no baja filas).
// - Al navegador solo vuelven conteos y tiempos; nunca ids, nombres ni correos.
// Esto genera actividad de lectura y verifica disponibilidad. No garantiza evitar la pausa automática del plan Free.

export const dynamic = 'force-dynamic';

type Resultado = { tabla: string; ok: boolean; filas: number | null; ms: number; nota: string };

function resumir(error: { code?: string; message?: string } | null): string {
  if (!error) return '';
  if (error.code === '42501') return 'Sin permiso de lectura';
  if (error.code === 'PGRST301' || error.code === 'PGRST302') return 'Sesión no válida o vencida';
  if (/fetch failed|network|ECONN|ETIMEDOUT|ENOTFOUND/i.test(error.message ?? '')) return 'No se pudo contactar a Supabase';
  return `Error de la base${error.code ? ` (${error.code})` : ''}`;
}

export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  if (!s.docente.es_admin) {
    return NextResponse.json({ error: 'Solo el administrador del colegio puede comprobar la conexión.' }, { status: 403 });
  }
  const { supabase } = s;
  const medir = async (tabla: string, consulta: () => PromiseLike<{ data: unknown; count: number | null; error: { code?: string; message?: string } | null }>): Promise<Resultado> => {
    const t0 = performance.now();
    try {
      const { data, count, error } = await consulta();
      const ms = Math.round(performance.now() - t0);
      if (error) return { tabla, ok: false, filas: null, ms, nota: resumir(error) };
      const filas = typeof count === 'number' ? count : Array.isArray(data) ? data.length : 0;
      return { tabla, ok: true, filas, ms, nota: filas === 0 ? 'Sin filas visibles (puede ser RLS)' : 'Lectura correcta' };
    } catch (e) {
      return { tabla, ok: false, filas: null, ms: Math.round(performance.now() - t0), nota: resumir(e as { message?: string }) };
    }
  };

  const t0 = performance.now();
  const tablas: Resultado[] = [];
  // Una a la vez, para no generar picos; son 4 consultas como máximo.
  tablas.push(await medir('instituciones', () => supabase.from('instituciones').select('id').limit(1)));
  tablas.push(await medir('docentes', () => supabase.from('docentes').select('id', { count: 'exact', head: true })));
  tablas.push(await medir('secciones', () => supabase.from('secciones').select('id', { count: 'exact', head: true })));
  tablas.push(await medir('ato_indicadores', () => supabase.from('ato_indicadores').select('codigo', { count: 'exact', head: true })));
  const ms = Math.round(performance.now() - t0);
  const ok = tablas.every(t => t.ok);
  return NextResponse.json(
    { ok, ms_servidor: ms, comprobado_en: new Date().toISOString(), tablas, operacion: 'Solo lectura' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
