'use client';

// Tutorial: una línea con lo que va primero, lo que ya está hecho y lo que falta. Los pasos están en pasos.ts.
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Check, Lock } from 'lucide-react';
import AppShell from '@/app/components/app-shell';
import type { ShellMe } from '@/app/components/app-shell';
import { esSoporte, usePasos } from './pasos';
import type { Linea, Persona } from './pasos';

export default function Page() { return <Suspense fallback={<AppShell active="tutorial">{null}</AppShell>}><Tutorial /></Suspense>; }

function Tutorial() {
  const pedida = useSearchParams().get('linea');
  const [me, setMe] = useState<(ShellMe & Persona) | null>(null);
  const [fallo, setFallo] = useState(false);
  useEffect(() => {
    let vivo = true;
    fetch('/api/me').then(r => { if (r.status === 401) window.location.href = '/login'; if (!r.ok) throw new Error(); return r.json(); })
      .then(d => { if (vivo) setMe(d); }).catch(() => { if (vivo) setFallo(true); });
    return () => { vivo = false; };
  }, []);
  const administrativo = me?.tipo_personal === 'administrativo';
  const soporte = !!me && esSoporte(me);
  const linea: Linea = administrativo || (soporte && pedida === 'colegio') ? 'colegio' : 'clases';
  const { pasos, error } = usePasos(me, linea);

  return <AppShell active="tutorial" me={me}>
    <div className="page-heading"><div><h1>{linea === 'colegio' ? 'Preparar el colegio' : 'Por dónde empezar'}</h1><p>Ve en orden: cada paso abre el siguiente.</p></div></div>
    {soporte && !administrativo && <div className="fam-tabs linea-tabs">
      <Link href="/tutorial" aria-current={linea === 'clases' ? 'page' : undefined}>Dar clases</Link>
      <Link href="/tutorial?linea=colegio" aria-current={linea === 'colegio' ? 'page' : undefined}>Preparar el colegio</Link></div>}
    {(error || fallo) && <div className="panel"><div className="empty-state"><strong>No se pudo revisar tu avance</strong><span>Revisa la conexión y vuelve a cargar la página.</span></div></div>}
    {!pasos && !error && !fallo && <p className="linea-nota">Revisando lo que ya tienes…</p>}
    {pasos && <ol className="linea">{pasos.map((p, i) => <li key={p.id} className={`linea-paso linea-${p.estado}`} aria-current={p.estado === 'sigue' ? 'step' : undefined}>
      <span className="linea-punto" aria-hidden="true">{p.estado === 'hecho' ? <Check size={20}/> : i + 1}</span>
      <div className="linea-caja">
        <div className="linea-texto"><h2>{p.titulo}</h2><p>{p.para}</p>
          {p.estado === 'hecho' && <p className="linea-estado">Listo{p.dato ? `: ${p.dato}` : ''}</p>}
          {p.estado === 'espera' && <p className="linea-estado"><Lock size={15} aria-hidden="true"/> Primero: {p.falta.join(' y ').toLowerCase()}</p>}
          {(p.estado === 'sigue' || p.estado === 'disponible') && <>{p.estado === 'sigue' && <p className="linea-estado">Sigue este paso{p.dato && linea === 'colegio' ? `: ${p.dato}` : ''}</p>}
            {p.estado === 'disponible' && !p.opcional && p.dato && linea === 'colegio' && <p className="linea-estado">{p.dato}</p>}
            {p.pedir && <p>{p.pedir}</p>}</>}
        </div>
        {p.accion && p.estado !== 'espera' && <Link className={`btn ${p.estado === 'sigue' ? 'primary' : 'secondary'}`} href={p.accion.href}>{p.accion.texto}</Link>}
      </div>
    </li>)}</ol>}
  </AppShell>;
}
