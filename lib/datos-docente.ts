// @skill: nextjs-supabase-arranque
import { todas, type SesionDocente } from '@/lib/session';
import { diasDesde, DIAS_AVISO_RESPALDO } from '@/lib/respaldo';
import { ESTUDIANTE_COLUMNAS, aStudent, type EstudianteFila } from '@/lib/student-fields';
import { SECCION_EMBEBIDA, datosSeccion, type SeccionEmbebida } from '@/lib/secciones';

// Datos que muestran las pantallas del docente. Cada función recibe la sesión YA comprobada
// (requireDocente) y lanza el error de Supabase si algo falla (las rutas lo traducen con errorJson).
// Las usan las rutas sueltas (/api/me, /api/sections, …) y /api/inicio, que las pide todas juntas
// con una sola comprobación de sesión (plan de rendimiento, etapa 4, 17/12/2026).

type ErrorSb = { code?: string; message?: string } | null;
const lanzar = (error: ErrorSb) => { if (error) throw error; };

// Datos del docente para el menú y los avisos (lo que devolvía /api/me).
export async function datosMe(s: SesionDocente) {
  const d = s.docente;
  const respalda = d.es_admin || d.puede_respaldar;
  const [resp, av, ax, bz] = await Promise.all([
    // Aviso de respaldo: solo para quien puede hacerlo. RLS solo le deja leer el registro de su colegio.
    respalda
      ? s.supabase.from('respaldos_descargas').select('descargado_en').eq('institucion_id', d.institucion_id)
          .order('descargado_en', { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve(null),
    // Avisos de asistencia sin leer (boletas ATO activadas por ausencias). Si la migración aún no está, 0.
    s.supabase.from('asistencia_avisos').select('id', { count: 'exact', head: true }).eq('docente_id', d.id).is('leido_en', null),
    // Auxiliar de asistencia (si la columna aún no existe, false).
    s.supabase.from('docentes').select('es_auxiliar, tipo_personal').eq('id', d.id).maybeSingle(),
    // Respuestas de familias sin leer en el buzón (si la migración aún no está, 0).
    s.supabase.rpc('buzon_no_leidos'),
  ]);
  let respaldo: { dias: number | null; aviso: boolean } | null = null;
  if (respalda) {
    const dias = diasDesde((resp?.data as { descargado_en?: string } | null)?.descargado_en);
    respaldo = { dias, aviso: dias === null || dias > DIAS_AVISO_RESPALDO };
  }
  return {
    avisos_asistencia: av.error ? 0 : (av.count ?? 0),
    es_auxiliar: !ax.error && !!(ax.data as { es_auxiliar?: boolean } | null)?.es_auxiliar,
    tipo_personal: (!ax.error && (ax.data as { tipo_personal?: string } | null)?.tipo_personal) || 'docente',
    buzon_no_leidos: bz.error ? 0 : Number(bz.data ?? 0),
    nombre: d.nombre_completo, correo: d.correo, es_admin: d.es_admin,
    puede_crear_estudiantes: d.es_admin || d.puede_crear_estudiantes,
    puede_ver_historial: d.es_admin || d.puede_ver_historial_ato,
    puede_respaldar: respalda, respaldo, colegio: d.instituciones?.nombre ?? '',
  };
}

// Secciones que el docente puede ver, con estudiantes vigentes y boletas ya contados en la base.
export async function listarSecciones(s: SesionDocente) {
  type Fila = { id: string; nombre: string; nivel: string | null; anio: number | null; estudiantes: number; boletas: number };
  const { data, error } = await s.supabase.rpc('secciones_con_conteos');
  lanzar(error);
  return ((data ?? []) as Fila[]).map(x => ({
    id: x.id, name: x.nombre, grade: x.nivel ?? '', school_year: String(x.anio ?? ''),
    student_count: x.estudiantes ?? 0, boleta_count: x.boletas ?? 0,
  }));
}

// Estudiantes con matrícula vigente en las secciones que el docente puede ver (RLS).
export async function listarEstudiantes(s: SesionDocente) {
  const filas = await todas<{ estudiantes: EstudianteFila | null; secciones: SeccionEmbebida }>((a, b) =>
    s.supabase.from('matriculas').select(`estudiantes(${ESTUDIANTE_COLUMNAS}), ${SECCION_EMBEBIDA}`).eq('vigente', true).range(a, b));
  return filas
    .filter(f => f.estudiantes)
    .map(f => ({ ...aStudent(f.estudiantes as EstudianteFila), ...datosSeccion(f.secciones) }))
    .sort((x, y) => `${x.first_surname} ${x.second_surname} ${x.first_name}`.localeCompare(`${y.first_surname} ${y.second_surname} ${y.first_name}`, 'es'));
}

// Boletas de las secciones del docente (RLS), sin las marcadas como Eliminada.
export async function listarBoletas(s: SesionDocente) {
  type Fila = {
    id: string; fecha_registro: string; estado: string; observaciones: string; estudiante_id: string;
    estudiantes: { nombre: string; apellido1: string; apellido2: string; id_externo: string } | null;
    secciones: SeccionEmbebida; boleta_alertas: { count: number }[];
  };
  const filas = await todas<Fila>((a, b) => s.supabase.from('boletas')
    .select(`id, fecha_registro, estado, observaciones, estudiante_id, estudiantes(nombre, apellido1, apellido2, id_externo), ${SECCION_EMBEBIDA}, boleta_alertas(count)`)
    .neq('estado', 'Eliminada')
    .order('fecha_registro', { ascending: false })
    .order('creado_en', { ascending: false })
    .range(a, b));
  return filas.map(b => ({
    id: b.id, registration_date: b.fecha_registro, status: b.estado, observations: b.observaciones,
    student_id: b.estudiante_id, first_name: b.estudiantes?.nombre ?? '', first_surname: b.estudiantes?.apellido1 ?? '',
    second_surname: b.estudiantes?.apellido2 ?? '', student_number: b.estudiantes?.id_externo ?? '',
    ...datosSeccion(b.secciones), alert_count: b.boleta_alertas?.[0]?.count ?? 0,
  }));
}

// Todas las secciones activas del colegio (id, nombre, nivel, año): destino al trasladar.
export async function seccionesColegio(s: SesionDocente) {
  const { data, error } = await s.supabase.rpc('secciones_del_colegio');
  lanzar(error);
  return data ?? [];
}

// Secciones del colegio para que el docente marque las suyas (sin datos de estudiantes).
export async function seccionesElegibles(s: SesionDocente) {
  const { data, error } = await s.supabase.rpc('secciones_para_elegir');
  lanzar(error);
  return data ?? [];
}
