'use client';

// Botón flotante «Atajos» solo para el administrador: abre una ventana con todos los atajos y rutas
// de la app (crear, día a día, grupos, administración y paneles de los servicios).
// Solo navega: no cambia datos. Los permisos reales los siguen revisando el servidor y la base (RLS).
// Teclado: Alt + A abre o cierra; Esc cierra.
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight, BookOpen, ClipboardCheck, Database, ExternalLink, FileClock, Gavel, HeartHandshake, Home,
  KeyRound, LifeBuoy, Mail, Plus, Search, ShieldAlert, UserCog, Users, X, Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

type Atajo = { nombre: string; ruta: string; icono: LucideIcon; externo?: boolean; nota?: string };
type Grupo = { titulo: string; atajos: Atajo[] };

const SUPABASE = 'https://supabase.com/dashboard/project/dqmjiqrggztdhqdasdwn';

const GRUPOS: Grupo[] = [
  { titulo: 'Crear ahora', atajos: [
    { nombre: 'Nueva boleta ATO', ruta: '/?v=boletas&nueva=1', icono: Plus },
    { nombre: 'Registrar incidencia', ruta: '/incidencias?nueva=1', icono: Plus },
    { nombre: 'Pasar asistencia', ruta: '/asistencia', icono: ClipboardCheck },
  ] },
  { titulo: 'Administración', atajos: [
    { nombre: 'Cuentas de docentes y permisos', ruta: '/admin', icono: UserCog, nota: 'Crear o restablecer contraseñas y descargar el Excel' },
    { nombre: 'Panel de soporte', ruta: '/soporte', icono: LifeBuoy, nota: 'Asignar secciones y materias, listas de asistencia' },
    { nombre: 'Encargados (familias)', ruta: '/admin/encargados', icono: HeartHandshake, nota: 'Entran con su cédula' },
    { nombre: 'Cargar base escolar', ruta: '/admin/base', icono: Database },
    { nombre: 'Catálogo de materias', ruta: '/admin/catalogo', icono: BookOpen },
    { nombre: 'Bitácora y respaldo', ruta: '/respaldo', icono: FileClock },
  ] },
  { titulo: 'Día a día', atajos: [
    { nombre: 'Inicio', ruta: '/', icono: Home },
    { nombre: 'Boletas ATO', ruta: '/?v=boletas', icono: ShieldAlert },
    { nombre: 'Incidencias', ruta: '/incidencias', icono: Gavel },
    { nombre: 'Asistencia', ruta: '/asistencia', icono: ClipboardCheck },
    { nombre: 'Buzón con familias', ruta: '/buzon', icono: Mail },
  ] },
  { titulo: 'Grupos', atajos: [
    { nombre: 'Estudiantes', ruta: '/?v=students', icono: Users },
    { nombre: 'Secciones', ruta: '/?v=sections', icono: BookOpen },
    { nombre: 'Mover estudiantes', ruta: '/?v=traslados', icono: ArrowLeftRight },
    { nombre: 'Mi contraseña', ruta: '/cuenta', icono: KeyRound },
  ] },
  { titulo: 'Paneles de los servicios', atajos: [
    { nombre: 'Supabase (base de datos)', ruta: SUPABASE, icono: Database, externo: true },
    { nombre: 'Usuarios de Auth', ruta: `${SUPABASE}/auth/users`, icono: Users, externo: true },
    { nombre: 'Vercel (despliegues)', ruta: 'https://vercel.com/epinapoqs/boletas-ato', icono: Zap, externo: true },
    { nombre: 'GitHub (código)', ruta: 'https://github.com/epinapoqs-droid/boletas-de-alerta-temprana', icono: ExternalLink, externo: true },
  ] },
];

const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export default function AdminAtajos() {
  const [abierto, setAbierto] = useState(false);
  const [busca, setBusca] = useState('');
  const caja = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'a' || e.key === 'A')) { e.preventDefault(); setAbierto(a => !a); }
      else if (e.key === 'Escape') setAbierto(false);
    };
    const fuera = (e: PointerEvent) => { if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false); };
    window.addEventListener('keydown', tecla);
    window.addEventListener('pointerdown', fuera);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('pointerdown', fuera); };
  }, []);

  useEffect(() => { if (abierto) campo.current?.focus(); }, [abierto]);

  const grupos = useMemo(() => {
    const q = sinTildes(busca.trim());
    if (!q) return GRUPOS;
    return GRUPOS.map(g => ({ ...g, atajos: g.atajos.filter(a => sinTildes(`${a.nombre} ${a.ruta} ${a.nota ?? ''} ${g.titulo}`).includes(q)) }))
      .filter(g => g.atajos.length);
  }, [busca]);

  const cerrar = () => { setAbierto(false); setBusca(''); };

  return <div className="atajos" ref={caja}>
    {abierto && <div className="atajos-panel" role="dialog" aria-label="Atajos del administrador">
      <div className="atajos-head">
        <div><strong>Atajos del administrador</strong><span>Alt + A para abrir o cerrar</span></div>
        <button className="icon-button" onClick={cerrar} aria-label="Cerrar los atajos"><X size={18}/></button>
      </div>
      <label className="atajos-busca"><Search size={16}/><input ref={campo} value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar atajo o ruta…" aria-label="Buscar atajo o ruta"/></label>
      <div className="atajos-lista">
        {grupos.map(g => <div key={g.titulo} className="atajos-grupo">
          <div className="atajos-titulo">{g.titulo}</div>
          {g.atajos.map(a => { const Icon = a.icono;
            const dentro = <><span className="atajos-icono"><Icon size={16}/></span><span className="atajos-texto"><b>{a.nombre}</b><small>{a.nota ?? (a.externo ? a.ruta.replace(/^https:\/\//, '') : a.ruta)}</small></span>{a.externo && <ExternalLink size={14} className="atajos-ext"/>}</>;
            return a.externo
              ? <a key={a.ruta} href={a.ruta} target="_blank" rel="noopener noreferrer" className="atajos-item" onClick={cerrar}>{dentro}</a>
              : <Link key={a.ruta} href={a.ruta} className="atajos-item" onClick={cerrar}>{dentro}</Link>;
          })}
        </div>)}
        {!grupos.length && <p className="atajos-vacio">No hay atajos con «{busca}».</p>}
      </div>
    </div>}
    <button className="atajos-boton" onClick={() => setAbierto(a => !a)} aria-expanded={abierto} aria-label="Atajos del administrador" title="Atajos del administrador (Alt + A)">
      {abierto ? <X size={20}/> : <Zap size={20}/>}<span>Atajos</span>
    </button>
  </div>;
}
