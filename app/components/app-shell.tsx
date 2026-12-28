'use client';

// Marco común de la app del docente, con el diseño del Registro Académico (estilo «Azul espacial»):
// franja de arriba en las pantallas, bienvenida grande en el inicio y barra inferior con «Más».
// Las decisiones de diseño están en DISENO.md; los colores, en app/estilo.css.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { CircleHelp, Gavel, LayoutGrid, LogOut, Plus, ShieldAlert, Zap } from 'lucide-react';
import AdminAtajos from './admin-atajos';
import { INICIO, TARJETAS, TUTORIAL, modulosColegio, tarjetasDe } from './modulos';
import type { Clave, Modulo } from './modulos';
import { useBarraRueda } from './barra-rueda';

export type { Clave } from './modulos';
export type ShellMe = {
  nombre: string; correo: string; colegio: string; es_admin: boolean; es_auxiliar?: boolean;
  puede_respaldar?: boolean; avisos_asistencia?: number; buzon_no_leidos?: number; tipo_personal?: string;
};

export default function AppShell({ active, me: meProp, onNuevaBoleta, children }: {
  active: Clave; me?: ShellMe | null;
  /** La pantalla de inicio abre el formulario ahí mismo; las demás van a la dirección que lo abre. */
  onNuevaBoleta?: () => void;
  children: ReactNode;
}) {
  const [meFetched, setMeFetched] = useState<ShellMe | null>(null);
  const [abierto, setAbierto] = useState(false);
  const [atajos, setAtajos] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const barra = useRef<HTMLElement>(null);
  const mas = useRef<HTMLButtonElement>(null);
  useBarraRueda(barra);
  const me = meProp ?? meFetched;

  // Si la pantalla no trae los datos del docente, el marco los pide una vez.
  useEffect(() => {
    if (meProp !== undefined) return;
    let vivo = true;
    fetch('/api/me').then(r => r.ok ? r.json() : null).then((d: ShellMe | null) => { if (vivo && d) setMeFetched(d); }).catch(() => {});
    return () => { vivo = false; };
  }, [meProp]);

  // Con «Más» abierto: Esc lo cierra y devuelve el foco al botón; un toque fuera también lo cierra.
  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape') { setAbierto(false); mas.current?.focus(); } };
    const fuera = (e: PointerEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    window.addEventListener('keydown', tecla);
    window.addEventListener('pointerdown', fuera);
    return () => { window.removeEventListener('keydown', tecla); window.removeEventListener('pointerdown', fuera); };
  }, [abierto]);

  // Sin clases: el personal administrativo trabaja en el Panel de soporte; los docentes de apoyo, en /apoyo.
  const apoyo = me?.tipo_personal === 'apoyo';
  const docente = !apoyo && me?.tipo_personal !== 'administrativo';
  const inicio = active === 'home';
  const colegio = modulosColegio(me);
  const modulos = docente ? tarjetasDe(me) : TARJETAS.filter(t => t.clave === 'cuenta');
  const actual = [...TARJETAS, ...colegio, TUTORIAL].find(m => m.clave === active)?.label ?? '';
  const avisosDe = (c: Clave) => c === 'asistencia' ? me?.avisos_asistencia ?? 0 : c === 'buzon' ? me?.buzon_no_leidos ?? 0 : 0;
  const avisos = docente ? avisosDe('asistencia') + avisosDe('buzon') : 0;
  const enMas = active === 'tutorial' || modulos.some(m => m.clave === active);
  const cerrar = () => setAbierto(false);

  const enBarra = ({ clave, href, label, icon: Icon }: Modulo, clase = '') => <Link key={clave} href={href} onClick={cerrar}
    className={`barra-item ${clase}`} aria-current={active === clave ? 'page' : undefined}><Icon size={17} aria-hidden="true" /><span>{label}</span></Link>;
  const fila = ({ clave, href, label, icon: Icon }: Modulo) => <Link key={clave} href={href} onClick={cerrar} className="mas-fila" aria-current={active === clave ? 'page' : undefined}>
    <Icon size={17} aria-hidden="true" /> <span>{label}</span>{avisosDe(clave) > 0 && <b className="aviso-num">{avisosDe(clave)}</b>}</Link>;

  return <div className={`marco ${inicio ? 'marco-inicio' : ''}`}>
    {!inicio && <header className="franja">
      <Link href={docente ? '/' : apoyo ? '/apoyo' : '/soporte'} className="franja-marca" aria-label="SAAT, ir al inicio"><ShieldAlert size={20} aria-hidden="true" /> SAAT</Link>
      <span className="franja-lugar">{actual}</span>
      <span className="franja-colegio">{me?.colegio || 'Conectando…'}</span>
      {active !== 'tutorial' && !apoyo && <Link className="franja-ayuda" href={colegio.some(m => m.clave === active) ? '/tutorial?linea=colegio' : '/tutorial'}><CircleHelp size={18} aria-hidden="true" /> Ayuda</Link>}
    </header>}

    <main className={inicio ? 'inicio' : 'content-wrap'}>{children}</main>

    {me?.es_admin && <AdminAtajos abierto={atajos} setAbierto={setAtajos} />}

    <div className="muelle" ref={caja}>
      {abierto && <div className="mas" id="menu-mas">
        <div className="mas-grupos">
          {/* En el inicio ya están a la vista como tarjetas. */}
          {!inicio && <div><div className="mas-titulo">{docente ? 'Módulos' : 'Mi cuenta'}</div>{modulos.map(fila)}{!apoyo && fila(TUTORIAL)}</div>}
          {docente && colegio.length > 0 && <div className="mas-colegio"><div className="mas-titulo">Colegio</div>{colegio.map(fila)}</div>}
          {me?.es_admin && <div><div className="mas-titulo">Administrador</div><button type="button" className="mas-fila" onClick={() => { cerrar(); setAtajos(true); }}><Zap size={17} aria-hidden="true" /> <span>Todos los atajos</span></button></div>}
        </div>
        <div className="mas-usuario"><span>{me?.nombre || 'Docente'}</span>
          <form action="/auth/signout" method="post"><button type="submit"><LogOut size={16} aria-hidden="true" /> Cerrar sesión</button></form></div>
      </div>}
      <nav className="barra" ref={barra} aria-label="Menú principal">
        {docente && <>
          {enBarra(INICIO)}
          {onNuevaBoleta
            ? <button type="button" className="barra-item" onClick={() => { cerrar(); onNuevaBoleta(); }}><Plus size={17} aria-hidden="true" /><span>Nueva boleta</span></button>
            : <Link className="barra-item" href="/?v=boletas&nueva=1"><Plus size={17} aria-hidden="true" /><span>Nueva boleta</span></Link>}
          {active !== 'incidencias' && <Link className="barra-item" href="/incidencias?nueva=1"><Gavel size={17} aria-hidden="true" /><span>Nueva incidencia</span></Link>}
        </>}
        {colegio.map(m => enBarra(m, docente ? 'solo-ancho' : ''))}
        <button type="button" ref={mas} className={`barra-item ${enMas ? 'actual' : ''}`} aria-expanded={abierto} aria-controls="menu-mas"
          aria-label={`Más opciones${enMas ? `. Estás en ${actual}` : ''}${avisos ? `. ${avisos} avisos sin leer` : ''}`} onClick={() => setAbierto(a => !a)}>
          <LayoutGrid size={17} aria-hidden="true" /><span>Más</span>{!inicio && avisos > 0 && <b className="aviso-num">{avisos}</b>}
        </button>
      </nav>
    </div>
  </div>;
}
