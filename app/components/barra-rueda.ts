'use client';

// La barra gira como una rueda: el botón bajo el cursor se acerca y los demás ceden espacio.
// Copiado del Registro Académico (components/layout/dock-wheel.ts y useDockWheel.ts, 25/12/2026).
import { useEffect } from 'react';
import type { RefObject } from 'react';

type Caja = { centro: number; ancho: number };
const CERCA = 0.24;       // cuánto crece el botón bajo el cursor
const ALCANCE = 250;      // px
const GIRO = 24;          // grados
const MINIMO = 0.9;       // los lejanos siguen siendo legibles

/** `fuerza` va de 0 (quieta) a 1. El ancho total no cambia y ningún botón pisa a su vecino. */
function posiciones(cajas: Caja[], cursor: number, fuerza: number) {
  const cerca = cajas.map(({ centro }) => (1 + Math.cos(Math.PI * Math.min(1, Math.abs(centro - cursor) / ALCANCE))) / 2);
  const suma = (v: number[]) => v.reduce((t, x) => t + x, 0);
  const crece = suma(cajas.map(({ ancho }, i) => ancho * cerca[i]));
  const resto = suma(cajas.map(({ ancho }, i) => ancho * (1 - cerca[i])));
  const gana = crece > 0 ? Math.min(CERCA, ((1 - MINIMO) * resto) / crece) * fuerza : 0;
  const cede = resto > 0 ? (gana * crece) / resto : 0;
  let corrido = 0;
  return cajas.map(({ centro, ancho }, i) => {
    const escala = 1 + gana * cerca[i] - cede * (1 - cerca[i]);
    const extra = ancho * (escala - 1);
    const x = corrido + extra / 2; corrido += extra;
    return { x, y: -3 * cerca[i] * fuerza, escala, giro: Math.max(-1, Math.min(1, (centro - cursor) / ALCANCE)) * GIRO * fuerza };
  });
}

/** No actúa en pantallas táctiles ni con movimiento reducido. */
export function useBarraRueda(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const barra = ref.current;
    if (!barra) return;
    const permitido = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
    let items: HTMLElement[] = []; let cajas: Caja[] = [];
    let meta = 0, cursor = 0, quiere = 0, fuerza = 0, cuadro = 0, antes = 0;
    const medir = () => {
      items = ([...barra.children] as HTMLElement[]).filter(i => i.offsetParent !== null);
      cajas = items.map(i => ({ centro: i.offsetLeft + i.offsetWidth / 2, ancho: i.offsetWidth }));
    };
    const limpiar = () => { for (const i of [...barra.children] as HTMLElement[]) { i.style.transform = ''; i.style.removeProperty('--giro'); } };
    const dibujar = (ahora: number) => {
      const paso = 1 - Math.exp(-Math.min(50, ahora - antes) / 70); antes = ahora;
      cursor += (meta - cursor) * paso; fuerza += (quiere - fuerza) * paso;
      const listo = Math.abs(meta - cursor) < 0.3 && Math.abs(quiere - fuerza) < 0.004;
      if (listo) { cursor = meta; fuerza = quiere; }
      if (listo && !quiere) { limpiar(); cuadro = 0; return; }
      posiciones(cajas, cursor, fuerza).forEach(({ x, y, escala, giro }, i) => {
        items[i].style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) perspective(420px) rotateY(${(giro * 0.6).toFixed(2)}deg) scale(${escala.toFixed(4)})`;
        items[i].style.setProperty('--giro', `${(giro * 1.5).toFixed(2)}deg`);
      });
      cuadro = listo ? 0 : requestAnimationFrame(dibujar);
    };
    const correr = () => { if (!cuadro) { antes = performance.now(); cuadro = requestAnimationFrame(dibujar); } };
    const apuntar = (x: number) => { if (!quiere) { medir(); if (!fuerza) cursor = x; } meta = x; quiere = 1; correr(); };
    const mueve = (e: PointerEvent) => { if (permitido.matches && e.pointerType === 'mouse') apuntar(e.clientX - barra.getBoundingClientRect().left - barra.clientLeft); };
    const foco = (e: FocusEvent) => { const i = e.target as HTMLElement; if (permitido.matches && i.matches(':focus-visible')) apuntar(i.offsetLeft + i.offsetWidth / 2); };
    const sale = () => { if (quiere) { quiere = 0; correr(); } };
    const reinicia = () => { cancelAnimationFrame(cuadro); cuadro = 0; quiere = 0; fuerza = 0; limpiar(); };
    barra.addEventListener('pointermove', mueve); barra.addEventListener('pointerleave', sale);
    barra.addEventListener('focusin', foco); barra.addEventListener('focusout', sale); window.addEventListener('resize', reinicia);
    return () => {
      reinicia();
      barra.removeEventListener('pointermove', mueve); barra.removeEventListener('pointerleave', sale);
      barra.removeEventListener('focusin', foco); barra.removeEventListener('focusout', sale); window.removeEventListener('resize', reinicia);
    };
  }, [ref]);
}
