'use client';

import { useState } from 'react';
import { FileJson2 } from 'lucide-react';
import PorGrado from '@/app/components/por-grado';
import { createClient } from '@/lib/supabase/client';
import { hoyCR, nombrePeriodo } from '@/lib/asistencia';
import { juntarPartes, type ParteAsistencia } from '@/lib/asistencia-json';

export type SeccionDescarga = { id: string; nombre: string; nivel: string; sigo?: boolean };

// Descarga la asistencia confirmada de las secciones marcadas en un archivo JSON para el Registro Académico.
// Docente: sus materias. todas = true (Panel de soporte): todas las materias de cada sección.
// Se pide una sección a la vez: el colegio entero no cabe en una sola respuesta.
export default function DescargaRegistro({ secciones, todas = false, docente, periodoInicial, avisar, fallar }: {
  secciones: SeccionDescarga[]; todas?: boolean; docente: string; periodoInicial?: 1 | 2; avisar: (m: string) => void; fallar: (m: string) => void;
}) {
  const [quitadas, setQuitadas] = useState<Set<string>>(() => new Set(todas ? secciones.filter(s => !s.sigo).map(s => s.id) : []));
  const [periodo, setPeriodo] = useState<0 | 1 | 2>(periodoInicial ?? 0);
  const [avance, setAvance] = useState<number | null>(null);
  const elegidas = secciones.filter(s => !quitadas.has(s.id));
  const cambiar = (id: string) => setQuitadas(q => { const n = new Set(q); if (!n.delete(id)) n.add(id); return n; });

  async function bajar() {
    setAvance(0);
    try {
      const sb = createClient(); const partes: ParteAsistencia[] = [];
      for (const [i, s] of elegidas.entries()) {
        setAvance(i);
        const { data, error } = await sb.rpc('exportar_asistencia', { p_seccion: s.id, p_todas: todas, p_periodo: periodo || null });
        if (error) throw new Error(`${s.nombre}: ${error.message || 'no se pudo leer la asistencia.'}`);
        partes.push(data as ParteAsistencia);
      }
      const pendientes = partes.reduce((n, p) => n + p.sin_confirmar, 0);
      if (!partes.some(p => p.grupos.length)) throw new Error(`No hay listas confirmadas en ${nombrePeriodo(periodo)} para esas secciones.${pendientes ? ` Hay ${pendientes} sin confirmar.` : ''}`);
      const archivo = juntarPartes(partes, { todas, docente, periodo: periodo || null, generado: new Date().toISOString() });
      const url = URL.createObjectURL(new Blob([JSON.stringify(archivo)], { type: 'application/json' })); const a = document.createElement('a');
      const cuales = elegidas.length === 1 ? elegidas[0].nombre.replace(/[^\w-]+/g, '-') : `${elegidas.length}-secciones`;
      a.href = url; a.download = `asistencia-registro_${cuales}_${periodo ? `periodo-${periodo}` : 'todo'}_${hoyCR()}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const listas = archivo.grupos.reduce((n, g) => n + g.sesiones.length, 0);
      avisar(`Archivo descargado con ${listas} lista(s) confirmada(s).${pendientes ? ` Quedaron fuera ${pendientes} sin confirmar.` : ''}`);
    } catch (e) { fallar(e instanceof Error ? e.message : 'No se pudo preparar el archivo.'); }
    finally { setAvance(null); }
  }

  return <div className="panel ms-respaldo" role="group" aria-label="Asistencia para el Registro Académico">
    <label>Para el Registro Académico<select value={periodo} onChange={e => setPeriodo(Number(e.target.value) as 0 | 1 | 2)}>{([1, 2, 0] as const).map(p => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}</select></label>
    <button className="btn primary" disabled={avance !== null || !elegidas.length} onClick={() => void bajar()}><FileJson2 size={17} aria-hidden="true"/> {avance === null ? `Descargar ${elegidas.length === secciones.length ? 'todas' : elegidas.length}` : `Preparando ${avance + 1} de ${elegidas.length}…`}</button>
    {secciones.length > 1 && <fieldset className="dr-secciones" disabled={avance !== null}><legend>Secciones que lleva el archivo</legend>
      <button type="button" className="text-button" onClick={() => setQuitadas(new Set())}>Marcar todas</button>
      {todas && secciones.some(s => s.sigo) && <button type="button" className="text-button" onClick={() => setQuitadas(new Set(secciones.filter(s => !s.sigo).map(s => s.id)))}>Solo las que sigo</button>}
      <button type="button" className="text-button" onClick={() => setQuitadas(new Set(secciones.map(s => s.id)))}>Quitar todas</button>
      <PorGrado lista={secciones} nota={g => <span>{g.filter(s => !quitadas.has(s.id)).length} marcadas</span>}>{(g, grado) => { const llenas = g.every(s => !quitadas.has(s.id)); return <>
        <button type="button" className="text-button" onClick={() => setQuitadas(q => { const n = new Set(q); for (const s of g) { if (llenas) n.add(s.id); else n.delete(s.id); } return n; })}>{llenas ? 'Quitar' : 'Marcar'} todo {grado}</button>
        <div className="dr-casillas">{g.map(s => <label key={s.id}><input type="checkbox" checked={!quitadas.has(s.id)} onChange={() => cambiar(s.id)}/> {s.nombre}</label>)}</div></>; }}</PorGrado>
    </fieldset>}
    <p>Solo lleva listas confirmadas. En el programa de la computadora: Asistencia → «Cargar de Boletas». El archivo tiene nombres y cédulas: guárdalo en un lugar protegido.</p>
  </div>;
}
