// @skill: tutorial-que-sabe-que-falta
'use client';

// Franja del inicio para quien empieza: el paso que sigue y la línea corta. Desaparece al pasar la primera
// lista o al tocar «Ocultar» (se recuerda en este navegador para no volver a consultar la base).
import { useState } from 'react';
import Link from 'next/link';
import { Check, X } from 'lucide-react';
import { usePasos } from './pasos';
import type { Persona } from './pasos';

const CLAVE = 'saat-para-empezar-oculto:';
const leer = (correo: string) => { try { return localStorage.getItem(CLAVE + correo) === '1'; } catch { return false; } };
const guardar = (correo: string) => { try { localStorage.setItem(CLAVE + correo, '1'); } catch { /* sin almacenamiento: se vuelve a mostrar */ } };

export default function ParaEmpezar({ me }: { me: Persona & { correo: string } }) {
  const [oculto, setOculto] = useState(() => leer(me.correo));
  const { pasos } = usePasos(oculto ? null : me, 'clases');
  if (oculto || !pasos) return null;
  const linea = pasos.filter(p => p.id !== 'boleta');
  if (linea.find(p => p.id === 'lista')?.estado === 'hecho') { guardar(me.correo); return null; }
  const sigue = linea.find(p => p.estado === 'sigue');
  if (!sigue) return null;
  return <section className="empezar" aria-label="Para empezar">
    <div className="empezar-sigue">
      <div><h2>Primero: {sigue.titulo.toLowerCase()}</h2><p>{sigue.para}{sigue.pedir ? ` ${sigue.pedir}` : ''}</p></div>
      <div className="empezar-botones">{sigue.accion && <Link className="empezar-ir" href={sigue.accion.href}>{sigue.accion.texto}</Link>}
        <button type="button" onClick={() => { guardar(me.correo); setOculto(true); }}><X size={16} aria-hidden="true"/> Ocultar</button></div>
    </div>
    <ol>{linea.map((p, i) => <li key={p.id} className={`empezar-${p.estado}`} aria-current={p.estado === 'sigue' ? 'step' : undefined}><span aria-hidden="true">{p.estado === 'hecho' ? <Check size={15}/> : i + 1}</span>{p.titulo}</li>)}</ol>
  </section>;
}
