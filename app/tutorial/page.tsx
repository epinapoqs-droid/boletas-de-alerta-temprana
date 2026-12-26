'use client';

// Tutorial para docentes. El tema va en la dirección (/tutorial?t=lista): así «Ayuda» abre el que corresponde a cada pantalla.
import { Fragment, Suspense, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import AppShell from '@/app/components/app-shell';
import { TEMAS } from './temas';

// *texto* → negrita
const conNegrita = (t: string) => t.split('*').map((x, i) => i % 2 ? <strong key={i}>{x}</strong> : <Fragment key={i}>{x}</Fragment>);

export default function Page() { return <Suspense fallback={<AppShell active="tutorial">{null}</AppShell>}><Tutorial /></Suspense>; }

function Tutorial() {
  const pedido = useSearchParams().get('t');
  const i = Math.max(0, TEMAS.findIndex(t => t.id === pedido));
  const tema = TEMAS[i]; const antes = TEMAS[i - 1]; const sigue = TEMAS[i + 1];
  const titulo = useRef<HTMLHeadingElement>(null);
  const primera = useRef(true);
  // Al cambiar de tema, el título nuevo queda a la vista (en el celular la lista de temas está arriba) y recibe el foco.
  useEffect(() => {
    if (primera.current) { primera.current = false; if (!pedido) return; }
    titulo.current?.focus({ preventScroll: true });
    titulo.current?.scrollIntoView({ block: window.innerWidth <= 900 ? 'start' : 'nearest' });
  }, [tema.id, pedido]);

  return <AppShell active="tutorial">
    <div className="page-heading"><div><h1>Tutorial</h1><p>Elige lo que necesitas hacer y sigue los pasos.</p></div></div>
    <div className="tutorial">
      <nav className="panel tutorial-temas" aria-label="Temas del tutorial">{TEMAS.map(t => <Link key={t.id} href={`/tutorial?t=${t.id}`} scroll={false} aria-current={t.id === tema.id ? 'true' : undefined}>
        <strong>{t.titulo}</strong><span>{t.resumen}</span></Link>)}</nav>
      <article className="panel tutorial-tema" key={tema.id}>
        <div className="tutorial-cabeza">
          <div><h2 ref={titulo} tabIndex={-1}>{tema.titulo}</h2><p>{tema.resumen}.</p>
            {tema.abrir && <Link className="btn primary" href={tema.abrir.href}>{tema.abrir.texto}</Link>}</div>
          {/* eslint-disable-next-line @next/next/no-img-element -- ya viene optimizada */}
          <img src={`/ilustraciones/${tema.dibujo}`} alt="" width={604} height={268}/>
        </div>
        {tema.bloques.map((b, n) => <section key={n}>
          {b.titulo && <h3>{b.titulo}</h3>}
          {b.pasos && <ol>{b.pasos.map((p, k) => <li key={k}><span>{conNegrita(p)}</span></li>)}</ol>}
          {b.texto && <p>{conNegrita(b.texto)}</p>}
          {b.tabla && <dl>{b.tabla.map(([a, c]) => <div key={a}><dt>{a}</dt><dd>{c}</dd></div>)}</dl>}
        </section>)}
        <div className="tutorial-pie">
          {antes ? <Link className="btn secondary" href={`/tutorial?t=${antes.id}`} scroll={false}><ArrowLeft size={16} aria-hidden="true"/> {antes.titulo}</Link> : <span/>}
          {sigue && <Link className="btn secondary" href={`/tutorial?t=${sigue.id}`} scroll={false}>{sigue.titulo} <ArrowRight size={16} aria-hidden="true"/></Link>}
        </div>
      </article>
    </div>
  </AppShell>;
}
