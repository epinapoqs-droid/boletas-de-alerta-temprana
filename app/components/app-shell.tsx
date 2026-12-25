'use client';

// Marco común de la app del docente: cabecera y barra abajo a la derecha con el menú que se despliega
// como un talonario (una hoja por grupo). Todas las pantallas del docente lo usan, así la navegación
// no se pierde al pasar de Boletas a Asistencia, Incidencias o el Buzón. El diseño se explica en DISENO.md.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ChevronUp, LogOut, Plus } from 'lucide-react';
import AdminAtajos from './admin-atajos';

export type ShellMe = {
  nombre: string; correo: string; colegio: string; es_admin: boolean; es_auxiliar?: boolean;
  puede_respaldar?: boolean; avisos_asistencia?: number; buzon_no_leidos?: number; tipo_personal?: string;
};
export type Clave = 'home' | 'boletas' | 'incidencias' | 'asistencia' | 'buzon' | 'students' | 'sections' | 'traslados'
  | 'encargados' | 'soporte' | 'admin' | 'respaldo' | 'cuenta';

type Item = { clave: Clave; href: string; label: string; badge?: number; ver?: boolean };
type Hoja = { titulo: string; tono: string; items: Item[] };

export default function AppShell({ active, me: meProp, onNuevaBoleta, children }: {
  active: Clave; me?: ShellMe | null;
  /** La pantalla de inicio abre el formulario ahí mismo; las demás van a la dirección que lo abre. */
  onNuevaBoleta?: () => void;
  children: ReactNode;
}) {
  const [meFetched, setMeFetched] = useState<ShellMe | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [atajos, setAtajos] = useState(false);
  const barra = useRef<HTMLElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const me = meProp ?? meFetched;

  // Si la pantalla no trae los datos del docente, el marco los pide una vez.
  useEffect(() => {
    if (meProp !== undefined) return;
    let vivo = true;
    fetch('/api/me').then(r => r.ok ? r.json() : null).then((d: ShellMe | null) => { if (vivo && d) setMeFetched(d); }).catch(() => {});
    return () => { vivo = false; };
  }, [meProp]);

  // Con el menú abierto: Esc lo cierra y devuelve el foco al botón; un toque fuera también lo cierra.
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); boton.current?.focus(); } };
    const fuera = (e: PointerEvent) => { if (!barra.current?.contains(e.target as Node)) setAbierto(false); };
    window.addEventListener('keydown', tecla);
    window.addEventListener('pointerdown', fuera);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('pointerdown', fuera); };
  }, [abierto]);

  // Personal administrativo: no da clases; su trabajo está en el Panel de soporte.
  const administrativo = me?.tipo_personal === 'administrativo';
  const docente = !administrativo;
  // De arriba hacia abajo: lo de todos los días queda junto a la barra, cerca del pulgar.
  const hojas: Hoja[] = [
    { titulo: 'Colegio', tono: 'rosada', items: [
      { clave: 'soporte', href: '/soporte', label: 'Panel de soporte', ver: !!(me?.es_admin || me?.es_auxiliar || administrativo) },
      { clave: 'encargados', href: '/admin/encargados', label: 'Encargados', ver: !!(me?.es_admin || me?.es_auxiliar) },
      { clave: 'admin', href: '/admin', label: 'Administración', ver: !!me?.es_admin },
      { clave: 'respaldo', href: '/respaldo', label: 'Bitácora y respaldo', ver: !!me?.puede_respaldar },
    ] },
    { titulo: 'Mis grupos', tono: 'amarilla', items: [
      { clave: 'students', href: '/?v=students', label: 'Estudiantes', ver: docente },
      { clave: 'sections', href: '/?v=sections', label: 'Mis secciones', ver: docente },
      { clave: 'traslados', href: '/?v=traslados', label: 'Mover estudiantes', ver: docente },
    ] },
    { titulo: 'Día a día', tono: 'blanca', items: [
      { clave: 'home', href: '/', label: 'Inicio', ver: docente },
      { clave: 'boletas', href: '/?v=boletas', label: 'Boletas ATO', ver: docente },
      { clave: 'incidencias', href: '/incidencias', label: 'Incidencias', ver: docente },
      { clave: 'asistencia', href: '/asistencia', label: 'Asistencia', badge: me?.avisos_asistencia, ver: docente },
      { clave: 'buzon', href: '/buzon', label: 'Buzón con familias', badge: me?.buzon_no_leidos, ver: docente },
    ] },
  ];
  const visibles = hojas.map(h => ({ ...h, items: h.items.filter(i => i.ver !== false) })).filter(h => h.items.length);
  const actual = active === 'cuenta' ? 'Mi contraseña' : hojas.flatMap(h => h.items).find(i => i.clave === active)?.label ?? '';
  const avisos = docente ? (me?.avisos_asistencia ?? 0) + (me?.buzon_no_leidos ?? 0) : 0;
  const cerrar = () => setAbierto(false);

  return <div className="marco">
    <header className="cabecera">
      <Link href={administrativo ? '/soporte' : '/'} className="cabecera-marca" aria-label="SAAT, ir al inicio">SAAT</Link>
      <span className="cabecera-colegio">{me?.colegio || 'Conectando…'}</span>
      {active !== 'home' && <span className="cabecera-lugar">{actual}</span>}
      {docente && active !== 'incidencias' && <Link className="cabecera-accion" href="/incidencias?nueva=1"><Plus size={17} aria-hidden="true" /> Incidencia</Link>}
    </header>

    <main className="content-wrap">{children}</main>

    {me?.es_admin && <AdminAtajos abierto={atajos} setAbierto={setAtajos} />}

    <nav className={`talonario ${abierto ? 'abierto' : ''}`} aria-label="Menú principal" ref={barra}>
      <div className="talonario-hojas" id="menu-principal" inert={!abierto}>
        <div className="hoja hoja-cuenta">
          <strong>{me?.nombre || 'Docente'}</strong>
          <Link href="/cuenta" onClick={cerrar}>Mi contraseña</Link>
          <form action="/auth/signout" method="post"><button type="submit"><LogOut size={16} aria-hidden="true" /> Salir</button></form>
        </div>
        {visibles.map(h => <div key={h.titulo} className={`hoja hoja-${h.tono}`}>
          <strong className="hoja-titulo">{h.titulo}</strong>
          <div className="hoja-lista">
            {h.items.map(i => <Link key={i.clave} href={i.href} onClick={cerrar} aria-current={active === i.clave ? 'page' : undefined}>
              <span>{i.label}</span>{(i.badge ?? 0) > 0 && <b>{i.badge}</b>}
            </Link>)}
            {h.titulo === 'Colegio' && me?.es_admin && <button type="button" onClick={() => { cerrar(); setAtajos(true); }}><span>Atajos</span></button>}
          </div>
        </div>)}
      </div>
      <div className="talonario-barra">
        {docente
          ? <>{onNuevaBoleta
              ? <button type="button" onClick={() => { cerrar(); onNuevaBoleta(); }}>Nueva boleta</button>
              : <Link href="/?v=boletas&nueva=1">Nueva boleta</Link>}
            <Link href="/asistencia" onClick={cerrar}>Pasar lista</Link></>
          : <><Link href="/soporte" onClick={cerrar}>Soporte</Link>
            {me?.es_auxiliar && <Link href="/admin/encargados" onClick={cerrar}>Encargados</Link>}</>}
        <button type="button" ref={boton} className="talonario-menu" onClick={() => setAbierto(a => !a)} aria-expanded={abierto} aria-controls="menu-principal">
          {abierto ? 'Cerrar' : 'Menú'}
          {!abierto && avisos > 0 ? <b aria-label={`${avisos} avisos sin leer`}>{avisos}</b> : <ChevronUp size={18} aria-hidden="true" />}
        </button>
      </div>
    </nav>
  </div>;
}
