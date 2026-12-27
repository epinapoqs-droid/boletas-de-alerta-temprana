// @skill: importar-con-simulacro
'use client';

import { useState } from 'react';
import AppShell from '@/app/components/app-shell';
import type { ChangeEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, ArrowLeft, Check, Database, FileJson, Search, Upload, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { revisarBase, type BaseEscolar, type ResumenCarga } from '@/lib/base-escolar';

const MAX_MB = 10;

// Carga de la base escolar JSON 1.0.0 que exporta el Registro. El archivo se lee en este navegador
// y va directo a Supabase con la sesión del administrador (rpc importar_base): no pasa por Vercel ni por GitHub.
export default function CargarBasePage() {
  const [archivo, setArchivo] = useState<{ nombre: string; base: BaseEscolar } | null>(null);
  const [error, setError] = useState(''); const [ocupado, setOcupado] = useState(false);
  const [simulado, setSimulado] = useState<ResumenCarga | null>(null); const [final, setFinal] = useState<ResumenCarga | null>(null);

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    setError(''); setSimulado(null); setFinal(null); setArchivo(null);
    const f = e.target.files?.[0]; e.target.value = '';
    if (!f) return;
    if (f.size > MAX_MB * 1024 * 1024) { setError(`El archivo pesa más de ${MAX_MB} MB.`); return; }
    let raw: unknown;
    try { raw = JSON.parse(await f.text()); } catch { setError('El archivo no contiene JSON válido.'); return; }
    const r = revisarBase(raw);
    if (!r.ok) { setError(r.error); return; }
    setArchivo({ nombre: f.name, base: r.base });
  }

  async function llamar(aplicar: boolean) {
    if (!archivo) return;
    setOcupado(true); setError('');
    try {
      const { data, error: e } = await createClient().rpc('importar_base', { p: archivo.base, p_aplicar: aplicar });
      if (e) { setError(e.message || 'No se pudo cargar la base.'); return; }
      if (aplicar) { setFinal(data as ResumenCarga); setSimulado(null); } else setSimulado(data as ResumenCarga);
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo conectar con Supabase.'); }
    finally { setOcupado(false); }
  }

  function cargar() {
    if (!simulado) return;
    const borra = simulado.colegio?.accion === 'reemplaza_prueba' && simulado.borrados_prueba;
    const aviso = borra ? `\n\nSe BORRARÁN los datos ficticios: ${borra.secciones} secciones, ${borra.estudiantes} estudiantes y ${borra.boletas} boletas de prueba.` : '';
    if (!window.confirm(`¿Cargar la base de “${archivo?.base.institution.name}” en Supabase?${aviso}\n\nLos docentes y sus cuentas se quedan.`)) return;
    void llamar(true);
  }

  const b = archivo?.base;
  return <AppShell active="admin">
    <div className="page-heading"><div><div className="eyebrow">ADMINISTRACIÓN</div><h1>Cargar base escolar</h1><p>Sube el JSON que exporta el Registro Académico (machote 1.0.0). Primero se revisa sin guardar nada; después decides si se carga.</p></div>
      <div className="heading-actions"><Link className="btn secondary" href="/admin"><ArrowLeft size={16}/> Volver</Link></div></div>
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
    <div className="privacy-note"><span className="privacy-dot"/><span><strong>Privacidad:</strong> el archivo se lee en este navegador y va directo a Supabase con tu sesión de administrador. No se guarda en Vercel ni en GitHub. Cada docente verá solo los estudiantes de sus secciones.</span></div>

    <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>1. Elegir el archivo</h2><p>Base escolar JSON del Registro (hasta {MAX_MB} MB).</p></div>
      <label className="btn primary small-btn"><FileJson size={15}/> Elegir JSON<input type="file" accept="application/json,.json" hidden onChange={e => void elegir(e)}/></label></div>
      {b && <div className="table-wrap"><table><tbody>
        <tr><td>Archivo</td><td><strong>{archivo?.nombre}</strong>{b.metadata?.source === 'datos-de-prueba' && <span className="chip-admin">datos de prueba</span>}</td></tr>
        <tr><td>Colegio</td><td><strong>{b.institution.name}</strong>{b.institution.institutionalCode ? ` · código ${b.institution.institutionalCode}` : ''}</td></tr>
        <tr><td>Contenido</td><td>{b.academicYears.map(a => a.year).join(', ')} · {b.grades.length} niveles · {b.sections.length} secciones · {b.teachers.length} docentes · {b.students.length} estudiantes · {b.enrollments.length} matrículas · {b.modules?.ato?.boletas?.length ?? 0} boletas ATO</td></tr>
      </tbody></table></div>}
    </div>

    {b && !final && <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>2. Revisar (simulacro)</h2><p>Hace toda la carga y la deshace al final: te muestra qué pasaría sin cambiar nada.</p></div>
      <button className="btn secondary small-btn" disabled={ocupado} onClick={() => void llamar(false)}><Search size={15}/> {ocupado && !simulado ? 'Revisando…' : 'Revisar'}</button></div>
      {simulado && <Resumen r={simulado}/>}
    </div>}

    {simulado && !final && <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2>3. Cargar a Supabase</h2><p>Guarda de verdad lo que viste en el simulacro, en una sola transacción: si algo falla, no queda nada a medias.</p></div>
      <button className="btn primary small-btn" disabled={ocupado} onClick={cargar}><Upload size={15}/> {ocupado ? 'Cargando…' : 'Cargar base'}</button></div></div>}

    {final && <div className="panel" style={{ marginTop: 15 }}><div className="panel-head"><div><h2><Check size={16}/> Base cargada</h2><p>Ya está en Supabase. Los docentes la ven al recargar la app.</p></div><Link className="btn secondary small-btn" href="/admin"><Database size={15}/> Ir a docentes</Link></div><Resumen r={final}/></div>}
  </AppShell>;
}

function Resumen({ r }: { r: ResumenCarga }) {
  const filas: [string, string][] = [
    ['Colegio', r.colegio?.accion === 'reemplaza_prueba' ? `Se reemplaza el colegio de prueba por “${r.colegio.nombre}”${r.colegio.codigo ? ` (código ${r.colegio.codigo})` : ''}` : r.colegio?.accion === 'coincide' ? `Coincide con “${r.colegio.nombre}”` : `Colegio de prueba (${r.colegio?.nombre ?? ''})`],
    ...(r.borrados_prueba ? [['Datos ficticios que se borran', `${r.borrados_prueba.secciones} secciones · ${r.borrados_prueba.estudiantes} estudiantes · ${r.borrados_prueba.boletas} boletas`] as [string, string]] : []),
    ['Docentes guía', `${r.docentes.por_correo} por correo · ${r.docentes.por_nombre} por nombre · ${r.docentes.por_codigo} por código · ${r.docentes.creados_sin_cuenta} nuevos sin cuenta · ${r.docentes.ignorados} del archivo sin usar`],
    ['Secciones', `${r.secciones.nuevas} nuevas · ${r.secciones.actualizadas} ya estaban · ${r.secciones.sin_guia} sin guía`],
    ['Estudiantes', `${r.estudiantes.nuevos} nuevos · ${r.estudiantes.ya_estaban} ya estaban`],
    ['Matrículas', `${r.matriculas.nuevas} nuevas · ${r.matriculas.iguales} iguales · ${r.matriculas.se_respeta_la_web} se quedan como en la web`],
    ['Boletas ATO', `${r.boletas.nuevas} nuevas · ${r.boletas.ya_estaban} ya estaban · ${r.boletas.sin_estudiante} sin estudiante`],
  ];
  return <>
    {r.colegio?.accion === 'reemplaza_prueba' && <div className="privacy-note" style={{ margin: '0 19px 12px', background: '#fff0ef', borderColor: '#f1d2d1', color: '#a54147' }}><AlertTriangle size={15}/><span><strong>Primera carga real:</strong> se borran todos los datos ficticios (secciones, estudiantes y boletas de prueba) y el colegio toma el nombre y el código del archivo. Los docentes y sus cuentas se quedan.</span></div>}
    <div className="table-wrap"><table><tbody>{filas.map(([k, v]) => <tr key={k}><td>{k}</td><td><strong>{v}</strong></td></tr>)}</tbody></table></div>
    {r.docentes.lista_creados.length > 0 && <div className="table-wrap" style={{ marginTop: 10 }}><table><thead><tr><th>DOCENTE GUÍA NUEVO (SIN CUENTA)</th><th>CORREO</th></tr></thead><tbody>{r.docentes.lista_creados.map(d => <tr key={d.correo}><td>{d.nombre}</td><td>{d.correo.endsWith('@pendiente.invalid') ? 'sin correo en el archivo' : d.correo}</td></tr>)}</tbody></table></div>}
    {r.matriculas.lista_web.length > 0 && <div className="table-wrap" style={{ marginTop: 10 }}><table><thead><tr><th>ESTUDIANTE MOVIDO EN LA WEB</th><th>SECCIÓN EN LA WEB (SE QUEDA)</th><th>SECCIÓN EN EL ARCHIVO</th></tr></thead><tbody>{r.matriculas.lista_web.map((m, i) => <tr key={i}><td>{m.estudiante}</td><td>{m.en_la_web}</td><td>{m.en_el_archivo}</td></tr>)}</tbody></table></div>}
  </>;
}
