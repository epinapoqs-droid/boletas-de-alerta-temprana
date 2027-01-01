// @skill: tutorial-que-sabe-que-falta
'use client';

// La línea del tutorial: qué va primero y qué depende de qué. Cada paso mira los datos reales
// (secciones, materias, estudiantes, listas, encargados y mensajes) para saber si ya está hecho.
// Solo lee: los permisos los sigue decidiendo la base (RLS y funciones).
import { useEffect, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export type Persona = { es_admin: boolean; es_auxiliar?: boolean; tipo_personal?: string; puede_crear_estudiantes?: boolean };
export type Linea = 'clases' | 'colegio';
/** hecho · sigue (el primero que toca) · disponible (ya se puede) · espera (le falta un paso anterior) */
export type Estado = 'hecho' | 'sigue' | 'disponible' | 'espera';
type Accion = { href: string; texto: string };
type Base = { id: string; titulo: string; para: string; hecho: boolean; dato?: string; necesita?: string[]; accion?: Accion; pedir?: string; opcional?: boolean };
export type Paso = Base & { estado: Estado; falta: string[] };

export const esSoporte = (p: Persona) => !!(p.es_admin || p.es_auxiliar || p.tipo_personal === 'administrativo');
const n = (c: number, uno: string, varios: string) => `${c} ${c === 1 ? uno : varios}`;

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as T;
}
/** Estudiantes con encargado vigente. Solo administración y auxiliares pueden contarlos. */
async function contarEncargados() {
  const { count, error } = await createClient().from('encargado_estudiante').select('estudiante_id', { count: 'exact', head: true }).is('hasta', null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

async function pasosClases(p: Persona): Promise<Base[]> {
  const gestiona = !!(p.es_admin || p.es_auxiliar);
  const [secciones, materias, hilos, encargados] = await Promise.all([
    rpc<{ mia: boolean; estudiantes: number }[]>('secciones_para_elegir').then(s => s.filter(x => x.mia)),
    rpc<{ sesiones: number }[]>('mis_asignaciones', { p_todas: false }),
    rpc<unknown[]>('buzon_mis_hilos'),
    gestiona ? contarEncargados() : Promise.resolve(null),
  ]);
  const estudiantes = secciones.reduce((t, s) => t + Number(s.estudiantes ?? 0), 0);
  const listas = materias.reduce((t, m) => t + Number(m.sesiones ?? 0), 0);
  return [
    { id: 'seccion', titulo: 'Tener sección asignada', para: 'Es el grupo al que le das clases. Sin sección no ves estudiantes.', hecho: secciones.length > 0, dato: n(secciones.length, 'sección', 'secciones'),
      ...(esSoporte(p) ? { accion: { href: '/soporte?v=asignaciones', texto: 'Asignar sección' } } : { pedir: 'Te la asignan los auxiliares: pídesela a ellos.' }) },
    { id: 'materia', titulo: 'Tener materia asignada', para: 'Va con cada sección. Es lo que te deja pasar lista.', necesita: ['seccion'], hecho: materias.length > 0, dato: n(materias.length, 'materia', 'materias'),
      ...(gestiona ? { accion: { href: '/soporte?v=asignaciones', texto: 'Asignar materia' } } : { pedir: 'Te la asignan los auxiliares junto con la sección.' }) },
    { id: 'estudiantes', titulo: 'Agregar estudiantes', para: 'Ya vienen con la sección. Si falta alguien, avísales a los auxiliares.', necesita: ['seccion'], hecho: estudiantes > 0, dato: n(estudiantes, 'estudiante', 'estudiantes'),
      accion: p.puede_crear_estudiantes ? { href: '/?v=students', texto: 'Agregar estudiante' } : { href: '/?v=students', texto: 'Ver estudiantes' } },
    { id: 'lista', titulo: 'Pasar lista', para: 'Abres la sesión, marcas quién faltó y confirmas.', necesita: ['materia', 'estudiantes'], hecho: listas > 0, dato: n(listas, 'lista abierta', 'listas abiertas'), accion: { href: '/asistencia', texto: 'Pasar lista' } },
    { id: 'encargado', titulo: 'Agregar encargado', para: 'Es quien recibe los mensajes de cada estudiante.', necesita: ['estudiantes'], hecho: (encargados ?? 0) > 0 || hilos.length > 0,
      dato: encargados === null ? 'Registrado por soporte' : `${n(encargados, 'estudiante', 'estudiantes')} con encargado`, opcional: encargados === null,
      ...(gestiona ? { accion: { href: '/admin/encargados', texto: 'Agregar encargado' } } : { pedir: 'Lo registra soporte. El Buzón te avisa si a un estudiante le falta.' }) },
    { id: 'mensaje', titulo: 'Enviar un mensaje', para: 'Eliges al estudiante y le llega a su encargado.', necesita: ['estudiantes', 'encargado'], hecho: hilos.length > 0, dato: n(hilos.length, 'conversación', 'conversaciones'), accion: { href: '/buzon', texto: 'Escribir a una familia' } },
    { id: 'boleta', titulo: 'Boletas ATO e incidencias', para: 'Se usan cuando haga falta: solo necesitas la sección con sus estudiantes.', necesita: ['estudiantes'], hecho: false, opcional: true, accion: { href: '/?v=boletas&nueva=1', texto: 'Hacer una boleta' } },
  ];
}

async function pasosColegio(p: Persona): Promise<Base[]> {
  const gestiona = !!(p.es_admin || p.es_auxiliar);
  const [secciones, materias, personas, encargados] = await Promise.all([
    rpc<{ estudiantes: number }[]>('soporte_secciones'), rpc<{ activo: boolean }[]>('soporte_materias'),
    rpc<{ tipo_personal: string; materias: number }[]>('soporte_docentes'), gestiona ? contarEncargados() : Promise.resolve(null),
  ]);
  const estudiantes = secciones.reduce((t, s) => t + Number(s.estudiantes ?? 0), 0);
  const activas = materias.filter(m => m.activo).length;
  const docentes = personas.filter(x => x.tipo_personal === 'docente'); const listos = docentes.filter(d => d.materias > 0).length;
  const soloAdmin = 'Esto lo hace el administrador.';
  return [
    { id: 'base', titulo: 'Cargar secciones y estudiantes', para: 'Vienen juntos en la base escolar que exporta el Registro, con los docentes.', hecho: secciones.length > 0 && estudiantes > 0, dato: `${n(secciones.length, 'sección', 'secciones')} y ${n(estudiantes, 'estudiante', 'estudiantes')}`,
      ...(p.es_admin ? { accion: { href: '/admin/base', texto: 'Cargar base escolar' } } : { pedir: soloAdmin }) },
    { id: 'materias', titulo: 'Agregar materias', para: 'La lista de materias del colegio. Se crean aquí o se carga el catálogo.', necesita: ['base'], hecho: activas > 0, dato: n(activas, 'materia activa', 'materias activas'), accion: { href: '/soporte?v=materias', texto: 'Agregar materia' } },
    { id: 'asignar', titulo: 'Asignar a cada docente', para: 'Eliges docente, sección y materia. Con eso ya puede pasar lista.', necesita: ['base', 'materias'], hecho: docentes.length > 0 && listos === docentes.length, dato: `${listos} de ${docentes.length} docentes con materia`, accion: { href: '/soporte?v=asignaciones', texto: 'Asignar' } },
    { id: 'cuentas', titulo: 'Crear las cuentas de docentes', para: 'Cada docente entra con su correo y la contraseña que le entregas; al entrar elige la suya.', necesita: ['base'], hecho: false, opcional: true,
      ...(p.es_admin ? { accion: { href: '/admin', texto: 'Ver cuentas' } } : { pedir: soloAdmin }) },
    { id: 'encargados', titulo: 'Agregar encargados y sus cuentas', para: 'Sin encargado, los docentes no pueden escribirle a esa familia.', necesita: ['base'], hecho: encargados !== null && estudiantes > 0 && encargados >= estudiantes,
      dato: encargados === null ? undefined : `${encargados} de ${estudiantes} estudiantes con encargado`, opcional: encargados === null,
      ...(gestiona ? { accion: { href: '/admin/encargados', texto: 'Agregar encargado' } } : { pedir: 'Lo hacen el administrador y los auxiliares.' }) },
  ];
}

/** Calcula el estado de cada paso. Un paso opcional sin datos no detiene a los que siguen. */
export function ordenar(base: Base[]): Paso[] {
  const de = new Map(base.map(b => [b.id, b]));
  const cumple = (id: string): boolean => { const b = de.get(id)!; return b.hecho || (!!b.opcional && (b.necesita ?? []).every(cumple)); };
  let marcado = false;
  return base.map(b => {
    const falta = (b.necesita ?? []).filter(id => !cumple(id)).map(id => de.get(id)!.titulo);
    let estado: Estado = b.hecho ? 'hecho' : falta.length ? 'espera' : 'disponible';
    if (estado === 'disponible' && !b.opcional && !marcado) { estado = 'sigue'; marcado = true; }
    return { ...b, estado, falta };
  });
}

/** Pasos con su estado. `null` mientras carga o si no hay persona; `error` si la base no respondió. */
export function usePasos(persona: Persona | null, linea: Linea) {
  const [r, setR] = useState<{ clave: string; pasos: Paso[] | null; error: boolean } | null>(null);
  const clave = persona ? [linea, persona.es_admin, persona.es_auxiliar, persona.tipo_personal, persona.puede_crear_estudiantes].join('|') : '';
  useEffect(() => {
    if (!persona) return;
    let vivo = true;
    (linea === 'colegio' ? pasosColegio(persona) : pasosClases(persona))
      .then(b => { if (vivo) setR({ clave, pasos: ordenar(b), error: false }); })
      .catch(() => { if (vivo) setR({ clave, pasos: null, error: true }); });
    return () => { vivo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- «clave» resume a la persona y la línea
  }, [clave]);
  return r && r.clave === clave ? r : { pasos: null, error: false };
}
