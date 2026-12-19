'use client';

// Marco común de la app del docente: barra lateral (computadora) o barra inferior con menú (celular),
// y la barra superior con accesos rápidos. Todas las pantallas del docente lo usan, así la navegación
// no se pierde al pasar de Boletas a Asistencia, Incidencias o el Buzón.
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowLeftRight, BookOpen, ChevronRight, ClipboardCheck, FileClock, Gavel, HeartHandshake, Home, KeyRound,
  LifeBuoy, LogOut, Mail, Menu, Plus, ShieldAlert, UserCog, Users, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import AdminAtajos from './admin-atajos';

export type ShellMe = {
  nombre: string; correo: string; colegio: string; es_admin: boolean; es_auxiliar?: boolean;
  puede_respaldar?: boolean; avisos_asistencia?: number; buzon_no_leidos?: number; tipo_personal?: string;
};
export type Clave = 'home' | 'boletas' | 'incidencias' | 'asistencia' | 'buzon' | 'students' | 'sections' | 'traslados'
  | 'encargados' | 'soporte' | 'admin' | 'respaldo' | 'cuenta';

type Item = { clave: Clave; href: string; label: string; icon: LucideIcon; badge?: number; ver?: boolean };

const iniciales = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'D';

export default function AppShell({ active, me: meProp, children }: { active: Clave; me?: ShellMe | null; children: ReactNode }) {
  const [meFetched, setMeFetched] = useState<ShellMe | null>(null);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const me = meProp ?? meFetched;

  // Si la pantalla no trae los datos del docente, el marco los pide una vez.
  useEffect(() => {
    if (meProp !== undefined) return;
    let vivo = true;
    fetch('/api/me').then(r => r.ok ? r.json() : null).then((d: ShellMe | null) => { if (vivo && d) setMeFetched(d); }).catch(() => {});
    return () => { vivo = false; };
  }, [meProp]);

  const grupos: { titulo: string; items: Item[] }[] = [
    { titulo: 'Día a día', items: [
      { clave: 'home', href: '/', label: 'Inicio', icon: Home },
      { clave: 'boletas', href: '/?v=boletas', label: 'Boletas ATO', icon: ShieldAlert },
      { clave: 'incidencias', href: '/incidencias', label: 'Incidencias', icon: Gavel },
      { clave: 'asistencia', href: '/asistencia', label: 'Asistencia', icon: ClipboardCheck, badge: me?.avisos_asistencia },
      { clave: 'buzon', href: '/buzon', label: 'Buzón con familias', icon: Mail, badge: me?.buzon_no_leidos },
    ] },
    { titulo: 'Mis grupos', items: [
      { clave: 'students', href: '/?v=students', label: 'Estudiantes', icon: Users },
      { clave: 'sections', href: '/?v=sections', label: 'Mis secciones', icon: BookOpen },
      { clave: 'traslados', href: '/?v=traslados', label: 'Mover estudiantes', icon: ArrowLeftRight },
    ] },
    { titulo: 'Colegio', items: [
      { clave: 'soporte', href: '/soporte', label: 'Panel de soporte', icon: LifeBuoy, ver: !!(me?.es_admin || me?.es_auxiliar || me?.tipo_personal === 'administrativo') },
      { clave: 'encargados', href: '/admin/encargados', label: 'Encargados', icon: HeartHandshake, ver: !!(me?.es_admin || me?.es_auxiliar) },
      { clave: 'admin', href: '/admin', label: 'Administración', icon: UserCog, ver: !!me?.es_admin },
      { clave: 'respaldo', href: '/respaldo', label: 'Bitácora y respaldo', icon: FileClock, ver: !!me?.puede_respaldar },
    ] },
  ];
  // Personal administrativo: no da clases; su trabajo está en el Panel de soporte.
  const administrativo = me?.tipo_personal === 'administrativo';
  const soloDocente: Clave[] = ['home', 'boletas', 'incidencias', 'asistencia', 'buzon', 'students', 'sections', 'traslados'];
  if (administrativo) for (const g of grupos) g.items = g.items.map(i => soloDocente.includes(i.clave) ? { ...i, ver: false } : i);
  const todos = grupos.flatMap(g => g.items);
  const actual = todos.find(i => i.clave === active)?.label ?? (active === 'cuenta' ? 'Mi contraseña' : '');
  const barraInferior: Clave[] = administrativo ? ['soporte', 'encargados'] : ['home', 'boletas', 'incidencias', 'asistencia'];
  const cerrar = () => setMenuAbierto(false);

  const enlace = (i: Item) => {
    const Icon = i.icon;
    return <Link key={i.clave} href={i.href} onClick={cerrar} className={`nav-item nav-link ${active === i.clave ? 'active' : ''}`} aria-current={active === i.clave ? 'page' : undefined}>
      <Icon size={18} /><span>{i.label}</span>{(i.badge ?? 0) > 0 && <b>{i.badge}</b>}
    </Link>;
  };

  return <main className="app-shell">
    {menuAbierto && <div className="shell-velo" onClick={cerrar} aria-hidden="true" />}
    <aside className={`sidebar ${menuAbierto ? 'abierta' : ''}`} aria-label="Menú principal">
      <div className="brand">
        <div className="brand-mark"><ShieldAlert size={22} /></div>
        <div><strong>SAAT</strong><span>Sistema de Asistencia y Alertas Tempranas</span></div>
        <button className="shell-cerrar" onClick={cerrar} aria-label="Cerrar el menú"><X size={20} /></button>
      </div>
      <div className="school-chip"><span className="status-dot" /> {me?.colegio || 'Conectando…'} {me?.es_admin && <span className="chip-note">Admin</span>}</div>
      <nav className="side-nav">
        {grupos.map(g => {
          const visibles = g.items.filter(i => i.ver !== false);
          if (!visibles.length) return null;
          return <div key={g.titulo} className="nav-grupo"><div className="nav-label">{g.titulo.toUpperCase()}</div>{visibles.map(enlace)}</div>;
        })}
      </nav>
      <div className="sidebar-bottom">
        <div className="user-chip">
          <div className="avatar">{iniciales(me?.nombre ?? '')}</div>
          <div><strong>{me?.nombre || 'Docente'}</strong><Link href="/cuenta" onClick={cerrar} className="user-link"><KeyRound size={12} /> Mi contraseña</Link></div>
          <form className="signout-form" action="/auth/signout" method="post"><button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión"><LogOut size={17} /></button></form>
        </div>
      </div>
    </aside>

    <section className="main-area">
      <header className="topbar">
        <div className="breadcrumbs">
          {active !== 'home' ? <><Link href="/" className="miga-inicio">Inicio</Link><ChevronRight size={15} /><strong>{actual}</strong></> : <strong>Inicio</strong>}
        </div>
        {!administrativo && <div className="top-actions">
          <Link className="btn secondary small-btn rapido" href="/incidencias?nueva=1"><Plus size={15} /> <span>Incidencia</span></Link>
          <Link className="btn primary small-btn rapido" href="/?v=boletas&nueva=1"><Plus size={15} /> <span>Boleta</span></Link>
        </div>}
      </header>
      <div className="content-wrap">{children}</div>
    </section>

    {me?.es_admin && <AdminAtajos />}

    <nav className="bottom-nav" aria-label="Navegación rápida">
      {barraInferior.map(c => { const i = todos.find(x => x.clave === c)!; const Icon = i.icon;
        return <Link key={c} href={i.href} className={active === c ? 'active' : ''} aria-current={active === c ? 'page' : undefined}><Icon size={21} /><span>{i.label.replace(' ATO', '').replace('Panel de soporte', 'Soporte')}</span>{(i.badge ?? 0) > 0 && <b>{i.badge}</b>}</Link>; })}
      <button onClick={() => setMenuAbierto(true)} className={barraInferior.includes(active) ? '' : 'active'} aria-label="Abrir el menú completo">
        <Menu size={21} /><span>Menú</span>{((me?.buzon_no_leidos ?? 0) > 0) && <b>{me?.buzon_no_leidos}</b>}
      </button>
    </nav>
  </main>;
}
