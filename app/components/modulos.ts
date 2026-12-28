import {
  ArrowLeftRight, BookOpen, ClipboardCheck, FileClock, Gavel, HeartHandshake, Home, CircleHelp, HandHelping, KeyRound, LifeBuoy, Mail, ShieldAlert, UserCog, Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type Clave = 'home' | 'boletas' | 'incidencias' | 'asistencia' | 'buzon' | 'students' | 'sections' | 'traslados'
  | 'encargados' | 'soporte' | 'apoyo' | 'admin' | 'respaldo' | 'cuenta' | 'tutorial';
export type Modulo = { clave: Clave; href: string; label: string; icon: LucideIcon };
/** Tarjeta del inicio. El dibujo está en public/ilustraciones (proporción 9:4). */
export type Tarjeta = Modulo & { dibujo: string; etiqueta: string };

/** Tarjetas del inicio, en su orden. Fuera del inicio se abren con «Más». */
export const TARJETAS: Tarjeta[] = [
  { clave: 'sections', href: '/?v=sections', label: 'Mis secciones', icon: BookOpen, dibujo: 'secciones.webp', etiqueta: 'Grupos' },
  { clave: 'asistencia', href: '/asistencia', label: 'Asistencia', icon: ClipboardCheck, dibujo: 'asistencia.webp', etiqueta: 'Control diario' },
  { clave: 'boletas', href: '/?v=boletas', label: 'Boletas ATO', icon: ShieldAlert, dibujo: 'boletas.svg', etiqueta: 'Alerta temprana' },
  { clave: 'incidencias', href: '/incidencias', label: 'Incidencias', icon: Gavel, dibujo: 'incidencias.webp', etiqueta: 'Conducta' },
  { clave: 'students', href: '/?v=students', label: 'Estudiantes', icon: Users, dibujo: 'estudiantes.webp', etiqueta: 'Contactos' },
  { clave: 'buzon', href: '/buzon', label: 'Buzón', icon: Mail, dibujo: 'buzon.svg', etiqueta: 'Familias' },
  { clave: 'traslados', href: '/?v=traslados', label: 'Mover estudiantes', icon: ArrowLeftRight, dibujo: 'mover.svg', etiqueta: 'Traslados' },
  { clave: 'cuenta', href: '/cuenta', label: 'Mi cuenta', icon: KeyRound, dibujo: 'cuenta.svg', etiqueta: 'Contraseña' },
];

/** Mover estudiantes es solo de los auxiliares y la administración. */
export const puedeMover = (me: { es_admin?: boolean; es_auxiliar?: boolean } | null) => !!(me?.es_admin || me?.es_auxiliar);
export const tarjetasDe = (me: { es_admin?: boolean; es_auxiliar?: boolean } | null) => TARJETAS.filter(t => t.clave !== 'traslados' || puedeMover(me));

export const TUTORIAL: Modulo = { clave: 'tutorial', href: '/tutorial', label: 'Tutorial', icon: CircleHelp };
export const INICIO: Modulo = { clave: 'home', href: '/', label: 'Inicio', icon: Home };

/** Módulos del personal de soporte y administración: van en la barra (en el celular, dentro de «Más»). */
export function modulosColegio(me: { es_admin: boolean; es_auxiliar?: boolean; puede_respaldar?: boolean; tipo_personal?: string } | null): Modulo[] {
  if (!me) return [];
  const lista: (Modulo & { ver: boolean })[] = [
    { clave: 'soporte', href: '/soporte', label: 'Soporte', icon: LifeBuoy, ver: !!(me.es_admin || me.es_auxiliar || me.tipo_personal === 'administrativo') },
    { clave: 'apoyo', href: '/apoyo', label: 'Apoyo', icon: HandHelping, ver: !!(me.es_admin || me.es_auxiliar || me.tipo_personal === 'apoyo') },
    { clave: 'encargados', href: '/admin/encargados', label: 'Encargados', icon: HeartHandshake, ver: !!(me.es_admin || me.es_auxiliar) },
    { clave: 'admin', href: '/admin', label: 'Administración', icon: UserCog, ver: me.es_admin },
    { clave: 'respaldo', href: '/respaldo', label: 'Respaldo', icon: FileClock, ver: !!me.puede_respaldar },
  ];
  return lista.filter(m => m.ver);
}
