// @skill: importar-con-simulacro
'use client';

import { useState } from 'react';
import AppShell from '@/app/components/app-shell';
import type { ChangeEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, FileJson, Search, Upload, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';

type Catalogo = { modulo: string; version?: string; materias: { codigo: string; nombre: string }[]; plan_por_nivel?: Record<string, { materias: unknown[] }>; bloques_horario?: { bloques: unknown[] } };
type Resultado = { aplicado: boolean; materias: number; plan: number; bloques: number; niveles_sin_coincidencia: string[]; materias_desconocidas: string[] };

// Carga del catálogo de materias, plan de estudios por nivel y bloques horarios (JSON catalogo_materias_por_nivel).
// Se lee en este navegador y va directo a Supabase con la sesión del administrador (rpc importar_catalogo).
export default function CatalogoPage() {
  const [archivo, setArchivo] = useState<{ nombre: string; cat: Catalogo } | null>(null);
  const [error, setError] = useState(''); const [ocupado, setOcupado] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    setError(''); setRes(null); setArchivo(null);
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { setError('El archivo pesa más de 2 MB.'); return; }
    try {
      const cat = JSON.parse(await f.text()) as Catalogo;
      if (cat?.modulo !== 'catalogo_academico' || !Array.isArray(cat.materias)) throw new Error('Este archivo no es un catálogo de materias (falta "modulo": "catalogo_academico").');
      setArchivo({ nombre: f.name, cat });
    } catch (x) { setError(x instanceof Error && !(x instanceof SyntaxError) ? x.message : 'El archivo no contiene JSON válido.'); }
  }
  async function llamar(aplicar: boolean) {
    if (!archivo) return;
    setOcupado(true); setError('');
    try {
      const { data, error: e } = await createClient().rpc('importar_catalogo', { p: archivo.cat, p_aplicar: aplicar });
      if (e) { setError(e.message || 'No se pudo cargar el catálogo.'); return; }
      setRes(data as Resultado);
    } catch (x) { setError(x instanceof Error ? x.message : 'No se pudo conectar con Supabase.'); }
    finally { setOcupado(false); }
  }

  const c = archivo?.cat;
  return <AppShell active="admin">
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRACIÓN</div><h1>Catálogo de materias</h1><p>Materias, lecciones por semana de cada nivel y bloques horarios del colegio. Con esto cada docente elige sus materias y pasa lista.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href="/admin"><ArrowLeft size={16}/> Volver</Link></div></div>
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}

    <div className="panel"><div className="panel-head"><div><h2>1. Elegir el archivo</h2><p>JSON <code>catalogo_materias_por_nivel</code> (versión 1.1 o posterior). Se puede cargar de nuevo cuando cambie el plan: actualiza sin duplicar.</p></div>
      <label className="btn primary small-btn"><FileJson size={15}/> Elegir JSON<input type="file" accept="application/json,.json" hidden onChange={e => void elegir(e)}/></label></div>
      {c && <div className="table-wrap"><table><tbody>
        <tr><td>Archivo</td><td><strong>{archivo?.nombre}</strong>{c.version ? ` · versión ${c.version}` : ''}</td></tr>
        <tr><td>Contenido</td><td>{c.materias.length} materias · niveles {Object.keys(c.plan_por_nivel ?? {}).join(', ') || '—'} · {c.bloques_horario?.bloques?.length ?? 0} bloques</td></tr>
      </tbody></table></div>}
      {c && <div className="panel-footer"><button className="btn secondary" disabled={ocupado} onClick={() => void llamar(false)}><Search size={16}/> Revisar sin guardar</button>
        <button className="btn primary" disabled={ocupado || !res || res.aplicado} onClick={() => { if (window.confirm('¿Cargar el catálogo en Supabase? Reemplaza el plan de estudios del colegio; las materias y bloques existentes se actualizan.')) void llamar(true); }}><Upload size={16}/> Cargar</button></div>}</div>

    {res && <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>{res.aplicado ? <><Check size={18}/> Catálogo cargado</> : '2. Resultado de la revisión'}</h2>
      <p>{res.materias} materias · {res.plan} filas del plan · {res.bloques} bloques{res.aplicado ? '.' : '. Si está bien, pulsa «Cargar».'}</p></div></div>
      {res.niveles_sin_coincidencia.length > 0 && <div className="asis-nota"><AlertTriangle size={15}/> Niveles del archivo que no existen en la base del colegio (se omiten): {res.niveles_sin_coincidencia.join(', ')}. Carga primero la base escolar.</div>}
      {res.materias_desconocidas.length > 0 && <div className="asis-nota"><AlertTriangle size={15}/> Códigos del plan que no están en la lista de materias: {res.materias_desconocidas.join(', ')}.</div>}</div>}
  </AppShell>;
}
