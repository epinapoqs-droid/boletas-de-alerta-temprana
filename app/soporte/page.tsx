// @skill: panel-de-soporte
/*
 * ÍNDICE: busca «MARK» y el título. Lo escribe scripts/mapa-codigo.mjs.
 * - Tipos y pestañas
 * - Llamadas a la base y utilidades
 * - Marco del panel y pestañas
 * - Asignaciones: docente → secciones y materias
 * - Materias
 * - Secciones que sigo (filtro de trabajo)
 * - Listas de asistencia por sección
 * - Mover estudiantes (solo auxiliares y administración)
 * - Familias: la pantalla de encargados que ya existe
 */
'use client';

// Panel de soporte: lo usan el administrador, los auxiliares y el personal administrativo.
// Desde aquí se asignan las secciones y materias de cada docente, se crean materias, se eligen las
// secciones que cada quien sigue y se revisan las listas de asistencia. Todo lo decide la base
// (funciones soporte_* y RLS): la pantalla solo muestra y llama.
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/app/components/app-shell';
import PorGrado, { agrupar } from '@/app/components/por-grado';
import DescargaRegistro from '@/app/components/descarga-registro';
import Link from 'next/link';
import { AlertTriangle, ArrowLeftRight, BookOpen, Check, ClipboardList, Eye, FileDown, HeartHandshake, LifeBuoy, Plus, Search, Trash2, UserCog, X } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ESTADO_INFO, fechaLarga, letra, nombrePeriodo, resumenLecciones,
  type Asignacion, type DetalleSesion, type ResumenFila, type SesionFila,
} from '@/lib/asistencia';

// MARK: Tipos y pestañas
type Persona = { id: string; nombre: string; correo: string; es_admin: boolean; es_auxiliar: boolean; tipo_personal: string; secciones: number; materias: number; guia_de: string };
type Seccion = { id: string; nombre: string; nivel: string; nivel_orden: number; guia: string; estudiantes: number; docentes: number; materias: number; sesiones_abiertas: number; ultima_lista: string | null; sigo: boolean };
type MateriaAsig = { asignacion_id: string; materia_id: string; codigo: string; nombre: string; sesiones: number; unificada_con?: string | null };
type PlanFila = { materia_id: string; lecciones_semana: number; niveles: { nombre: string } | null };
type SeccionDocente = { seccion_id: string; seccion: string; nivel: string; nivel_orden: number; es_guia: boolean; rol: string; materias: MateriaAsig[] };
type Materia = { id: string; codigo: string; nombre: string; tipo: string; activo: boolean; materia_principal_id: string | null; materia_principal: string; asignaciones: number; niveles_en_plan: number };
type Pestana = 'asignaciones' | 'materias' | 'secciones' | 'listas' | 'traslados' | 'familias';
type Hallado = { id: string; id_externo: string; cedula: string; nombre_completo: string; seccion_id: string | null; seccion_nombre: string | null };

const PESTANAS: { clave: Pestana; nombre: string; icono: typeof UserCog }[] = [
  { clave: 'asignaciones', nombre: 'Asignaciones', icono: UserCog },
  { clave: 'materias', nombre: 'Materias', icono: BookOpen },
  { clave: 'secciones', nombre: 'Secciones que sigo', icono: Eye },
  { clave: 'listas', nombre: 'Listas de asistencia', icono: ClipboardList },
  { clave: 'traslados', nombre: 'Mover estudiantes', icono: ArrowLeftRight },
  { clave: 'familias', nombre: 'Familias', icono: HeartHandshake },
];

// MARK: Llamadas a la base y utilidades
async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) {
    if (error.code === 'PGRST301') window.location.assign('/login');
    throw new Error(error.message || 'Ocurrió un error con la base de datos.');
  }
  return data as T;
}
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'Ocurrió un error.';
const sinTildes = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// MARK: Marco del panel y pestañas
export default function SoportePage() {
  return <Suspense fallback={<AppShell active="soporte"><div className="panel"><div className="empty-state"><strong>Cargando…</strong></div></div></AppShell>}>
    <Soporte />
  </Suspense>;
}

function Soporte() {
  const params = useSearchParams(); const router = useRouter(); const ruta = usePathname();
  const v = params.get('v');
  const pestana: Pestana = PESTANAS.some(p => p.clave === v) ? v as Pestana : 'asignaciones';
  const ir = (p: Pestana) => router.replace(`${ruta}?v=${p}`, { scroll: false });

  const [secciones, setSecciones] = useState<Seccion[]>([]);
  const [materias, setMaterias] = useState<Materia[]>([]);
  const [permitido, setPermitido] = useState<boolean | null>(null);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [ocupado, setOcupado] = useState('');

  const recargarComunes = useCallback(async () => {
    const [s, m] = await Promise.all([rpc<Seccion[]>('soporte_secciones'), rpc<Materia[]>('soporte_materias')]);
    return { s, m };
  }, []);
  useEffect(() => {
    let vivo = true;
    recargarComunes()
      .then(({ s, m }) => { if (vivo) { setSecciones(s); setMaterias(m); setPermitido(true); } })
      .catch(e => { if (vivo) { setPermitido(false); setError(mensaje(e)); } });
    return () => { vivo = false; };
  }, [recargarComunes]);

  async function trabajo(etiqueta: string, f: () => Promise<string | void>) {
    setOcupado(etiqueta); setError(''); setAviso('');
    try { const m = await f(); if (m) setAviso(m); }
    catch (e) { setError(mensaje(e)); }
    finally { setOcupado(''); }
  }
  async function refrescarComunes() { const { s, m } = await recargarComunes(); setSecciones(s); setMaterias(m); }
  const ctx = { secciones, materias, ocupado, trabajo, refrescarComunes, avisar: setAviso, fallar: setError };

  return <AppShell active="soporte">
    <div className="page-heading"><div><div className="eyebrow">SOPORTE</div><h1>Panel de soporte</h1>
      <p>Para administración, auxiliares y personal administrativo: asigna secciones y materias a los docentes, crea materias y revisa las listas de asistencia de las secciones que sigues.</p></div></div>

    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')}><X size={15}/></button></div>}
    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')}><X size={15}/></button></div>}

    {permitido === false && <div className="panel"><div className="empty-state"><div className="empty-icon"><LifeBuoy size={22}/></div><strong>Este panel es para soporte</strong>
      <span>Lo usan el administrador, los auxiliares y el personal administrativo. Si te toca dar soporte, pídele al administrador que te marque en Administración.</span></div></div>}

    {permitido && <>
      <div className="fam-tabs" role="tablist">{PESTANAS.map(p => { const I = p.icono;
        return <button key={p.clave} role="tab" aria-selected={pestana === p.clave} className={pestana === p.clave ? 'active' : ''} onClick={() => ir(p.clave)}><I size={16}/> {p.nombre}</button>; })}</div>
      {pestana === 'asignaciones' && <Asignaciones {...ctx}/>}
      {pestana === 'materias' && <Materias {...ctx}/>}
      {pestana === 'secciones' && <SeccionesQueSigo {...ctx}/>}
      {pestana === 'listas' && <Listas {...ctx}/>}
      {pestana === 'traslados' && <Traslados {...ctx}/>}
      {pestana === 'familias' && <Familias/>}
    </>}
  </AppShell>;
}

type Ctx = { secciones: Seccion[]; materias: Materia[]; ocupado: string; trabajo: (e: string, f: () => Promise<string | void>) => Promise<void>; refrescarComunes: () => Promise<void>; avisar: (m: string) => void; fallar: (m: string) => void };

const traerDa = async () => Object.fromEntries((await rpc<{ docente_id: string; materias: string[] }[]>('soporte_materias_docentes')).map(x => [x.docente_id, x.materias]));

// MARK: Asignaciones: docente → secciones y materias
function Asignaciones({ secciones, materias, ocupado, trabajo, refrescarComunes }: Ctx) {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [buscar, setBuscar] = useState('');
  const [sel, setSel] = useState('');
  const [suyas, setSuyas] = useState<SeccionDocente[]>([]);
  const [nueva, setNueva] = useState<{ seccion: string; materia: string | null; conApoyo: boolean }>({ seccion: '', materia: null, conApoyo: false });
  const [plan, setPlan] = useState<PlanFila[]>([]);
  // Materias que da cada docente (códigos): solo para que salgan elegidas al asignarle una sección.
  const [da, setDa] = useState<Record<string, string[]>>({});

  useEffect(() => {
    let vivo = true;
    rpc<Persona[]>('soporte_docentes').then(p => { if (vivo) { setPersonas(p); setSel(s => s || p[0]?.id || ''); } }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    let vivo = true;
    traerDa().then(d => { if (vivo) setDa(d); }).catch(() => {});
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (!sel) return;
    let vivo = true;
    rpc<SeccionDocente[]>('soporte_asignaciones_docente', { p_docente: sel }).then(d => { if (vivo) setSuyas(d); }).catch(() => {});
    return () => { vivo = false; };
  }, [sel]);

  // Plan de estudios: lecciones por semana de cada materia en cada nivel.
  useEffect(() => {
    let vivo = true;
    createClient().from('plan_estudios').select('materia_id, lecciones_semana, niveles(nombre)').then(({ data }) => { if (vivo) setPlan((data ?? []) as unknown as PlanFila[]); });
    return () => { vivo = false; };
  }, []);
  const lecciones = (materia: string, nivel: string) => plan.find(p => p.materia_id === materia && p.niveles?.nombre === nivel)?.lecciones_semana ?? 0;
  const persona = personas.find(p => p.id === sel);
  const filtradas = useMemo(() => { const b = sinTildes(buscar.trim()); return b ? personas.filter(p => sinTildes(`${p.nombre} ${p.correo}`).includes(b)) : personas; }, [personas, buscar]);
  const activas = materias.filter(m => m.activo);
  const suMateria = activas.filter(m => da[sel]?.includes(m.codigo)); const otras = activas.filter(m => !suMateria.includes(m));
  // Con una sola materia, sale elegida hasta que se cambie a mano.
  const materia = nueva.materia ?? (suMateria.length === 1 ? suMateria[0].id : '');
  const fijarMaterias = (codigos: string[]) => trabajo('da', async () => {
    await rpc('soporte_fijar_materias', { p_docente: sel, p_codigos: codigos }); setDa(await traerDa()); setNueva(n => ({ ...n, materia: null }));
    return 'Materias del docente actualizadas.';
  });
  // Apoyo de la materia elegida en el nivel de la sección (Matemática de 7.º a 9.º → fortalecimiento).
  const nivelElegido = secciones.find(s => s.id === nueva.seccion)?.nivel ?? '';
  const apoyo = materia ? materias.find(m => m.activo && m.materia_principal_id === materia && lecciones(m.id, nivelElegido) > 0) : undefined;
  const elegirPersona = (id: string) => { setSel(id); setNueva({ seccion: '', materia: null, conApoyo: false }); };

  async function recargar() {
    const [p, d] = await Promise.all([rpc<Persona[]>('soporte_docentes'), rpc<SeccionDocente[]>('soporte_asignaciones_docente', { p_docente: sel })]);
    setPersonas(p); setSuyas(d); await refrescarComunes();
  }
  const asignarMateria = (seccion: string, materia: string, si: boolean) => trabajo('asig', async () => {
    await rpc('soporte_asignar_materia', { p_docente: sel, p_seccion: seccion, p_materia: materia, p_asignar: si });
    await recargar();
    return si ? 'Materia asignada: el docente ya la ve en su Asistencia.' : 'Materia quitada. Su asistencia se conserva.';
  });
  // El mismo docente da la materia y su apoyo: se asignan (o se quitan) juntas.
  const asignarVarias = (seccion: string, ids: string[], si: boolean) => trabajo('asig', async () => {
    for (const m of ids) await rpc('soporte_asignar_materia', { p_docente: sel, p_seccion: seccion, p_materia: m, p_asignar: si });
    await recargar();
    return si ? 'Asignadas las dos: si nadie más las da en esa sección, el docente ve una sola materia con el total de lecciones.' : 'Materia quitada. Su asistencia se conserva.';
  });
  const asignarSeccion = (seccion: string, si: boolean) => trabajo('sec', async () => {
    await rpc('soporte_asignar_seccion', { p_docente: sel, p_seccion: seccion, p_asignar: si });
    await recargar();
    return si ? 'Sección asignada: la ve en «Mis secciones».' : 'Sección quitada.';
  });

  return <div className="asis-layout">
    <aside className="panel asis-materias"><div className="panel-head"><div><h2>Personal</h2><p>{personas.length} persona(s) activas</p></div></div>
      <div className="toolbar"><div className="search-field"><Search size={15}/><input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar por nombre o correo" aria-label="Buscar personal"/></div></div>
      {filtradas.map(p => <button key={p.id} className={`asis-materia ${p.id === sel ? 'active' : ''}`} onClick={() => elegirPersona(p.id)}>
        <strong>{p.nombre}</strong>{da[p.id] && <span>{da[p.id].map(c => materias.find(m => m.codigo === c)?.nombre ?? c).join(', ')}</span>}
        <span>{p.secciones} sección(es) · {p.materias} materia(s){p.guia_de ? ` · guía de ${p.guia_de}` : ''}</span>
        {(p.es_admin || p.es_auxiliar || p.tipo_personal !== 'docente') && <span>{[p.es_admin && 'Administrador', p.es_auxiliar && 'Auxiliar', p.tipo_personal === 'administrativo' && 'Administrativo', p.tipo_personal === 'apoyo' && 'Docente de apoyo'].filter(Boolean).join(' · ')}</span>}
      </button>)}
    </aside>

    {persona?.tipo_personal === 'apoyo' && <section className="asis-main"><div className="panel"><div className="empty-state"><strong>{persona.nombre} es docente de apoyo</strong><span>Ya ve todas las secciones en «Apoyo», solo para consultar y descargar. No lleva materias.</span></div></div></section>}
    {persona && persona.tipo_personal !== 'apoyo' && <section className="asis-main">
      <div className="panel"><div className="panel-head"><div><h2>Asignar a {persona.nombre}</h2><p>Elegir una materia también le asigna la sección. «Solo la sección» le da la sección sin materia (por ejemplo, orientación).</p></div></div>
        <div className="sop-da"><strong>Materias que da:</strong>{suMateria.map(m => <span key={m.id} className="asis-chip">{m.nombre}
            <button className="text-button" aria-label={`Quitar ${m.nombre} de las materias que da`} disabled={!!ocupado} onClick={() => void fijarMaterias((da[sel] ?? []).filter(c => c !== m.codigo))}><X size={13}/></button></span>)}
          <select className="reg-select" aria-label="Agregar una materia que da" value="" disabled={!!ocupado} onChange={e => { if (e.target.value) void fijarMaterias([...(da[sel] ?? []), e.target.value]); }}>
            <option value="">{suMateria.length ? 'Agregar otra…' : 'Elige su materia…'}</option>{otras.map(m => <option key={m.id} value={m.codigo}>{m.nombre}</option>)}</select></div>
        <div className="asis-form">
          <label>Sección<select value={nueva.seccion} onChange={e => setNueva(n => ({ ...n, seccion: e.target.value, conApoyo: false }))}><option value="">Elige…</option>
            {agrupar(secciones).map(([grado, g]) => <optgroup key={grado} label={grado}>{g.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}</optgroup>)}</select></label>
          <label>Materia<select value={materia} onChange={e => setNueva(n => ({ ...n, materia: e.target.value, conApoyo: false }))}><option value="">Solo la sección</option>
            {suMateria.length > 0 && <optgroup label="Las que da">{suMateria.map(m => <option key={m.id} value={m.id}>{m.nombre} ({m.codigo})</option>)}</optgroup>}
            <optgroup label={suMateria.length ? 'Otras' : 'Todas'}>{otras.map(m => <option key={m.id} value={m.id}>{m.nombre} ({m.codigo})</option>)}</optgroup></select></label>
          <button className="btn primary" disabled={!!ocupado || !nueva.seccion} onClick={() => void (apoyo && nueva.conApoyo ? asignarVarias(nueva.seccion, [materia, apoyo.id], true) : materia ? asignarMateria(nueva.seccion, materia, true) : asignarSeccion(nueva.seccion, true))}>
            <Plus size={16}/> {ocupado === 'asig' || ocupado === 'sec' ? 'Asignando…' : 'Asignar'}</button>
        </div>
        {apoyo && <div className="asis-checks"><label className="asis-check"><input type="checkbox" checked={nueva.conApoyo} onChange={e => setNueva(n => ({ ...n, conApoyo: e.target.checked }))}/>
          <span><strong>También da la lección de fortalecimiento</strong> · {lecciones(materia, nivelElegido) + lecciones(apoyo.id, nivelElegido)} lecciones en total. Déjalo sin marcar si la da otro docente.</span></label></div>}</div>

      <div className="panel"><div className="panel-head"><div><h2>Secciones y materias</h2><p>{suyas.length} sección(es)</p></div></div>
        {!suyas.length && <div className="empty-state"><strong>Sin secciones todavía</strong><span>Asígnale una sección o una materia arriba.</span></div>}
        {suyas.length > 0 && <div className="table-wrap"><table><thead><tr><th>SECCIÓN</th><th>PAPEL</th><th>MATERIAS</th><th/></tr></thead><tbody>
          {suyas.map(s => <tr key={s.seccion_id}>
            <td><strong>{s.seccion}</strong>{s.nivel ? <span className="field-hint"> · {s.nivel}</span> : ''}</td>
            <td>{s.es_guia ? <span className="status-pill status-blue">Guía</span> : <span className="status-pill status-green">Docente</span>}</td>
            <td>{s.materias.length ? s.materias.filter(m => !m.unificada_con).map(m => { const unidas = s.materias.filter(x => x.unificada_con === m.asignacion_id);
              const total = unidas.length ? [m, ...unidas].reduce((n, x) => n + lecciones(x.materia_id, s.nivel), 0) : 0;
              return <span key={m.asignacion_id} className="asis-chip">{m.nombre}{total ? ` · ${total} lecciones` : ''}{m.sesiones ? ` · ${m.sesiones} sesión(es)` : ''}
              <button className="text-button" title={`Quitar ${m.nombre}`} aria-label={`Quitar ${m.nombre} de ${s.seccion}`} disabled={!!ocupado} onClick={() => {
                if (!window.confirm(`¿Quitarle ${m.nombre} en ${s.seccion} a ${persona.nombre}?${m.sesiones ? ' Su asistencia ya registrada se conserva.' : ''}`)) return;
                void (unidas.length ? asignarVarias(s.seccion_id, [...unidas.map(x => x.materia_id), m.materia_id], false) : asignarMateria(s.seccion_id, m.materia_id, false));
              }}><X size={13}/></button>
              {unidas.map(x => <button key={x.asignacion_id} className="text-button" disabled={!!ocupado} onClick={() => {
                if (window.confirm(`¿${persona.nombre} ya no da la lección de fortalecimiento en ${s.seccion}? Después asígnasela al otro docente (${x.nombre}).`)) void asignarMateria(s.seccion_id, x.materia_id, false);
              }}>El fortalecimiento lo da otro</button>)}</span>; }) : <span className="field-hint">Sin materias</span>}</td>
            <td className="row-actions">{!s.es_guia && !s.materias.length && <button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => {
              if (window.confirm(`¿Quitarle la sección ${s.seccion} a ${persona.nombre}? Dejará de ver a esos estudiantes.`)) void asignarSeccion(s.seccion_id, false);
            }}><Trash2 size={14}/> Quitar sección</button>}</td></tr>)}
        </tbody></table></div>}</div>
    </section>}
  </div>;
}

// MARK: Materias
function Materias({ materias, ocupado, trabajo, refrescarComunes }: Ctx) {
  const [form, setForm] = useState({ codigo: '', nombre: '', tipo: '', materia_principal_id: '' });
  const principales = materias.filter(m => m.activo && !m.materia_principal_id);
  const editar = (m: Materia, p: Record<string, unknown>, ok: string) => trabajo('edit', async () => {
    await rpc('soporte_editar_materia', { p_materia: m.id, p }); await refrescarComunes(); return ok;
  });

  return <div className="asis-main">
    <div className="panel"><div className="panel-head"><div><h2>Crear materia</h2><p>El código no se puede cambiar después (lo usan el catálogo y el Registro). Para materias de apoyo como FAE, elige su materia principal.</p></div></div>
      <div className="asis-form">
        <label>Código<input value={form.codigo} maxLength={12} placeholder="MAT" onChange={e => setForm(f => ({ ...f, codigo: e.target.value.toUpperCase() }))}/></label>
        <label>Nombre<input value={form.nombre} maxLength={120} placeholder="Matemática" onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}/></label>
        <label>Tipo<input value={form.tipo} maxLength={30} placeholder="basica" onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}/></label>
        <label>Es apoyo de<select value={form.materia_principal_id} onChange={e => setForm(f => ({ ...f, materia_principal_id: e.target.value }))}><option value="">No es de apoyo</option>
          {principales.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}</select></label>
        <button className="btn primary" disabled={!!ocupado || !form.codigo || !form.nombre} onClick={() => void trabajo('crear', async () => {
          await rpc('soporte_crear_materia', { p: form }); await refrescarComunes();
          const n = form.nombre; setForm({ codigo: '', nombre: '', tipo: '', materia_principal_id: '' }); return `Materia «${n}» creada.`;
        })}><Plus size={16}/> {ocupado === 'crear' ? 'Creando…' : 'Crear'}</button>
      </div></div>

    <div className="panel"><div className="panel-head"><div><h2>Materias del colegio</h2><p>{materias.filter(m => m.activo).length} activas · {materias.filter(m => !m.activo).length} inactivas</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>CÓDIGO</th><th>MATERIA</th><th>TIPO</th><th>APOYO DE</th><th>ASIGNADA A</th><th>ESTADO</th><th/></tr></thead><tbody>
        {materias.map(m => <tr key={m.id}>
          <td><code>{m.codigo}</code></td><td><strong>{m.nombre}</strong>{m.niveles_en_plan ? <span className="field-hint"> · en el plan de {m.niveles_en_plan} nivel(es)</span> : ''}</td>
          <td>{m.tipo}</td><td>{m.materia_principal || '—'}</td><td>{m.asignaciones} docente-sección</td>
          <td>{m.activo ? <span className="status-pill status-green">Activa</span> : <span className="status-pill status-amber">Inactiva</span>}</td>
          <td className="row-actions">
            <button className="text-button" disabled={!!ocupado} onClick={() => { const n = window.prompt('Nuevo nombre de la materia:', m.nombre); if (n && n.trim() && n !== m.nombre) void editar(m, { nombre: n }, 'Nombre actualizado.'); }}>Renombrar</button>
            <button className="text-button" disabled={!!ocupado} onClick={() => void editar(m, { activo: !m.activo }, m.activo ? 'Materia desactivada.' : 'Materia activada.')}>{m.activo ? 'Desactivar' : 'Activar'}</button>
          </td></tr>)}
      </tbody></table>{!materias.length && <div className="empty-state"><strong>Todavía no hay materias</strong><span>Créalas arriba o carga el catálogo en Administración.</span></div>}</div></div>
  </div>;
}

// MARK: Secciones que sigo (filtro de trabajo)
function SeccionesQueSigo({ secciones, ocupado, trabajo, refrescarComunes }: Ctx) {
  const seguir = (ids: string[], si: boolean) => trabajo('seguir', async () => {
    const n = await rpc<number>('soporte_secciones_elegir', { p_secciones: ids, p_seguir: si }); await refrescarComunes();
    return si ? `${n} sección(es) agregada(s) a las que sigues.` : `${n} sección(es) quitada(s).`;
  });

  return <div className="panel"><div className="panel-head"><div><h2>Secciones que sigo</h2>
    <p>Marca las secciones que atiendes. Es solo para ordenar tu trabajo: en «Listas de asistencia» aparecen primero. No cambia lo que puedes ver.</p></div>
    <span className="result-count">{secciones.filter(s => s.sigo).length} de {secciones.length}</span></div>
    <PorGrado lista={secciones} nota={g => <span>{g.filter(s => s.sigo).length} marcadas</span>}>{lista => { const todas = lista.every(s => s.sigo);
      return <><button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void seguir(lista.map(s => s.id), !todas)}>{todas ? 'Desmarcar el grado' : 'Marcar todo el grado'}</button>
        <div className="asis-checks sop-secciones">{lista.map(s => <label key={s.id} className="asis-check">
          <input type="checkbox" checked={s.sigo} disabled={!!ocupado} onChange={e => void seguir([s.id], e.target.checked)}/>
          <span><strong>{s.nombre}</strong> · {s.estudiantes} est. · {s.materias} materia(s){s.guia ? ` · guía: ${s.guia}` : ''}
            {s.sesiones_abiertas ? <b className="asis-pend"> · {s.sesiones_abiertas} sin confirmar</b> : ''}{s.ultima_lista ? <em> · última lista {fechaLarga(s.ultima_lista)}</em> : ''}</span></label>)}</div></>; }}</PorGrado>
  </div>;
}

// MARK: Listas de asistencia por sección
function Listas({ secciones, ocupado, trabajo, avisar, fallar }: Ctx) {
  const conListas = secciones.filter(s => s.ultima_lista);
  const seguidas = secciones.filter(s => s.sigo);
  const [verTodas, setVerTodas] = useState(false);
  const visibles = verTodas || !seguidas.length ? secciones : seguidas;
  const [secId, setSecId] = useState('');
  const [asigs, setAsigs] = useState<Asignacion[]>([]);
  const [asigId, setAsigId] = useState('');
  const [sesiones, setSesiones] = useState<SesionFila[]>([]);
  const [resumen, setResumen] = useState<ResumenFila[]>([]);
  const [detalle, setDetalle] = useState<DetalleSesion | null>(null);
  const [vista, setVista] = useState<'sesiones' | 'resumen'>('sesiones');
  const asig = asigs.find(a => a.id === asigId) ?? null;

  useEffect(() => {
    if (!secId) return;
    let vivo = true;
    rpc<Asignacion[]>('soporte_asistencia_seccion', { p_seccion: secId })
      .then(a => { if (vivo) { setAsigs(a); setAsigId(a[0]?.id ?? ''); setDetalle(null); } }).catch(() => {});
    return () => { vivo = false; };
  }, [secId]);
  useEffect(() => {
    if (!asigId) return;
    let vivo = true;
    Promise.all([rpc<SesionFila[]>('sesiones_de', { p_asignacion: asigId }), rpc<ResumenFila[]>('resumen_asistencia', { p_asignacion: asigId, p_periodo: null })])
      .then(([s, r]) => { if (vivo) { setSesiones(s); setResumen(r); } }).catch(() => {});
    return () => { vivo = false; };
  }, [asigId]);

  const abrir = (id: string) => trabajo('det', async () => { setDetalle(await rpc<DetalleSesion>('detalle_sesion', { p_sesion: id })); });

  return <div className="asis-main">
    {conListas.length > 0 && <details className="grado ms-descargas"><summary><FileDown size={18} aria-hidden="true"/><strong>Descargar asistencia</strong><span>Archivo para el Registro Académico</span></summary><div className="grado-cuerpo"><DescargaRegistro secciones={conListas} todas docente="" avisar={avisar} fallar={fallar}/></div></details>}
    <div className="panel"><PorGrado lista={visibles} abierto={s => s.id === secId} nota={g => { const n = g.reduce((t, s) => t + s.sesiones_abiertas, 0); return n > 0 && <span className="reg-pend">{n} sin confirmar</span>; }}>{g => <div className="toolbar">{g.map(s => <button key={s.id} className={`btn small-btn ${s.id === secId ? 'primary' : 'secondary'}`} onClick={() => setSecId(s.id)}>{s.nombre}{s.sesiones_abiertas ? ` (${s.sesiones_abiertas} sin confirmar)` : ''}</button>)}</div>}</PorGrado><div className="toolbar">
      {seguidas.length > 0 && <button className="text-button" onClick={() => setVerTodas(t => !t)}>{verTodas ? 'Solo las que sigo' : 'Ver todas las secciones'}</button>}
      {!seguidas.length && <span className="field-hint">Marca tus secciones en «Secciones que sigo» para ver solo esas.</span>}</div></div>

    {secId && !asigs.length && <div className="panel"><div className="empty-state"><strong>Sin materias asignadas en esta sección</strong><span>Asígnalas en la pestaña «Asignaciones».</span></div></div>}

    {asigs.length > 0 && <div className="asis-layout">
      <aside className="panel asis-materias"><div className="panel-head"><div><h2>Materias</h2><p>{asigs.length} en la sección</p></div></div>
        {asigs.map(a => <button key={a.id} className={`asis-materia ${a.id === asigId ? 'active' : ''}`} onClick={() => { setAsigId(a.id); setDetalle(null); }}>
          <strong>{a.materia}</strong><span>{a.docente}</span>
          <span>{a.sesiones} sesión(es){a.abiertas ? <b className="asis-pend"> · {a.abiertas} sin confirmar</b> : ''}{a.ultima ? ` · última ${fechaLarga(a.ultima)}` : ''}</span></button>)}
      </aside>

      {asig && <section className="asis-main">
        <div className="panel"><div className="toolbar asis-tabs">
          <button className={`btn small-btn ${vista === 'sesiones' ? 'primary' : 'secondary'}`} onClick={() => { setVista('sesiones'); setDetalle(null); }}>Sesiones ({sesiones.length})</button>
          <button className={`btn small-btn ${vista === 'resumen' ? 'primary' : 'secondary'}`} onClick={() => setVista('resumen')}>Resumen del año</button>
          <span className="result-count">{asig.seccion} · {asig.materia} · {asig.docente}</span></div></div>

        {vista === 'sesiones' && !detalle && <div className="panel"><div className="table-wrap"><table><thead><tr><th>FECHA</th><th>PERÍODO</th><th>LECCIONES</th><th>ESTADO</th><th>AUSENTES</th><th>TARDÍAS</th><th/></tr></thead><tbody>
          {sesiones.map(s => <tr key={s.id}><td><strong>{fechaLarga(s.fecha)}</strong></td><td>{s.periodo === 2 ? 'II' : 'I'}</td><td>{s.cantidad_lecciones}</td>
            <td>{s.estado === 'cerrada' ? <span className="status-pill status-green">Confirmada</span> : s.estado === 'reabierta' ? <span className="status-pill status-amber">Reabierta</span> : <span className="status-pill status-blue">Sin confirmar</span>}</td>
            <td>{s.ausentes}</td><td>{s.tardias}</td><td><button className="btn secondary small-btn" disabled={!!ocupado} onClick={() => void abrir(s.id)}>Ver lista</button></td></tr>)}
        </tbody></table>{!sesiones.length && <div className="empty-state"><strong>El docente todavía no ha pasado lista</strong></div>}</div></div>}

        {vista === 'sesiones' && detalle && <div className="panel">
          <div className="panel-head"><div><h2>{fechaLarga(detalle.fecha)} · {nombrePeriodo(detalle.periodo)} · {detalle.cantidad_lecciones} lección(es)</h2>
            <p>{detalle.seccion} · {detalle.materia} · {detalle.docente} · {detalle.estado === 'cerrada' ? 'Confirmada' : 'Sin confirmar'}. Solo lectura: pasar lista lo hace el docente.</p></div>
            <button className="btn secondary small-btn" onClick={() => setDetalle(null)}><X size={15}/> Cerrar vista</button></div>
          <div className="table-wrap"><table className="asis-tabla"><thead><tr><th>ESTUDIANTE</th>{Array.from({ length: detalle.cantidad_lecciones }, (_, i) => <th key={i}>L{(detalle.bloque_inicio ?? 1) + i}</th>)}<th>RESUMEN</th><th/></tr></thead><tbody>
            {detalle.estudiantes.map(e => <tr key={e.id}><td><strong>{e.nombre}</strong></td>
              {e.lecciones.map((x, i) => <td key={i}><span className={`asis-celda ${ESTADO_INFO[x].clase}`} title={ESTADO_INFO[x].nombre}>{letra(x)}</span></td>)}
              <td>{resumenLecciones(e.lecciones)}</td>
              <td className="row-actions">{detalle.puedo_justificar && e.lecciones.includes('AI') && <button className="text-button" disabled={!!ocupado} onClick={() => {
                const motivo = window.prompt(`Justificación OFICIAL de ${e.nombre} (cambia AI por J en la base y queda en el historial). Motivo:`); if (!motivo) return;
                void trabajo('just', async () => { const n = await rpc<number>('justificar_ausencia', { p_sesion: detalle.id, p_estudiante: e.id, p_motivo: motivo });
                  setDetalle(await rpc<DetalleSesion>('detalle_sesion', { p_sesion: detalle.id })); return `${n} lección(es) con justificación oficial.`; });
              }}>Justificación oficial</button>}</td></tr>)}
          </tbody></table></div></div>}

        {vista === 'resumen' && <div className="panel"><div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>LECCIONES</th><th>T</th><th>AI</th><th>J</th><th>E</th><th>AUSENTISMO</th><th>NOTA</th><th>RACHA</th></tr></thead><tbody>
          {resumen.map(r => <tr key={r.estudiante_id}><td><strong>{r.nombre}</strong></td><td>{r.lecciones}</td><td>{r.tardias}</td><td>{r.ai}</td><td>{r.justificadas}</td><td>{r.escapadas}</td>
            <td>{r.ausentismo === null ? '—' : `${Number(r.ausentismo).toFixed(2)} %`}</td>
            <td>{r.nota === 4 ? <span className="status-pill status-amber">4</span> : <span className="status-pill status-green">5</span>}</td>
            <td>{r.racha >= 2 ? <span className="status-pill status-red" title="Una ausencia más activa la boleta ATO">{r.racha}</span> : r.racha}</td></tr>)}
        </tbody></table>{!resumen.length && <div className="empty-state"><strong>Sin sesiones confirmadas todavía</strong></div>}</div></div>}
      </section>}
    </div>}
  </div>;
}

// MARK: Mover estudiantes (solo auxiliares y administración)
function Traslados({ secciones, ocupado, trabajo, refrescarComunes }: Ctx) {
  const [texto, setTexto] = useState('');
  const [hallados, setHallados] = useState<Hallado[] | null>(null);
  const [elegido, setElegido] = useState<Hallado | null>(null);
  const [destino, setDestino] = useState(''); const [motivo, setMotivo] = useState('');
  const buscar = () => trabajo('buscar', async () => {
    if (texto.trim().length < 2) throw new Error('Escribe al menos 2 letras del nombre, la cédula o el código.');
    setHallados(await rpc<Hallado[]>('buscar_estudiantes', { p_texto: texto.trim() })); setElegido(null);
  });
  return <div className="asis-main">
    <div className="panel"><div className="panel-head"><div><h2>Buscar estudiante</h2><p>Busca en todo el colegio por nombre, cédula o código. Al moverlo, sus boletas abiertas pasan a la sección nueva y queda registrado quién lo hizo.</p></div></div>
      <form className="toolbar" onSubmit={e => { e.preventDefault(); void buscar(); }}>
        <div className="search-field"><Search size={15}/><input value={texto} onChange={e => setTexto(e.target.value)} placeholder="Nombre, apellidos, cédula o código" aria-label="Buscar estudiante"/></div>
        <button className="btn primary small-btn" type="submit" disabled={!!ocupado}>{ocupado === 'buscar' ? 'Buscando…' : 'Buscar'}</button>
        <span className="result-count">{hallados ? `${hallados.length} encontrado(s)${hallados.length === 30 ? ' (máx. 30)' : ''}` : ''}</span></form>
      {hallados && <div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>CÉDULA</th><th>SECCIÓN ACTUAL</th><th/></tr></thead><tbody>
        {hallados.map(h => <tr key={h.id}><td><strong>{h.nombre_completo}</strong></td><td>{h.cedula || '—'}</td><td>{h.seccion_nombre || 'Sin sección'}</td>
          <td><button className="btn secondary small-btn" onClick={() => { setElegido(h); setDestino(''); setMotivo(''); }}><ArrowLeftRight size={14}/> Mover</button></td></tr>)}
      </tbody></table>{!hallados.length && <div className="empty-state"><strong>No encontré estudiantes con ese texto</strong></div>}</div>}</div>

    {elegido && <div className="panel"><div className="panel-head"><div><h2>Mover a {elegido.nombre_completo}</h2><p>Sección actual: {elegido.seccion_nombre || 'sin sección'}.</p></div>
      <button className="icon-button" aria-label="Cancelar" onClick={() => setElegido(null)}><X size={16}/></button></div>
      <div className="asis-form">
        <label>Sección nueva<select value={destino} onChange={e => setDestino(e.target.value)}><option value="">Elige…</option>
          {secciones.filter(s => s.id !== elegido.seccion_id).map(s => <option key={s.id} value={s.id}>{s.nombre}{s.nivel ? ` (${s.nivel})` : ''}</option>)}</select></label>
        <label>Motivo<input value={motivo} maxLength={300} placeholder="Ej.: cambio de horario" onChange={e => setMotivo(e.target.value)}/></label>
        <button className="btn primary" disabled={!!ocupado || !destino} onClick={() => {
          const nombre = secciones.find(s => s.id === destino)?.nombre ?? 'la sección nueva';
          if (!window.confirm(`¿Mover a ${elegido.nombre_completo} a ${nombre}?`)) return;
          void trabajo('mover', async () => {
            await rpc('trasladar_estudiante', { p_estudiante: elegido.id, p_seccion: destino, p_motivo: motivo });
            setElegido(null); setHallados(null); await refrescarComunes(); return `${elegido.nombre_completo} quedó en ${nombre}.`;
          });
        }}><ArrowLeftRight size={16}/> {ocupado === 'mover' ? 'Moviendo…' : 'Mover'}</button></div></div>}
  </div>;
}

// MARK: Familias: la pantalla de encargados que ya existe
function Familias() {
  return <div className="panel"><div className="empty-state"><div className="empty-icon"><HeartHandshake size={22}/></div><strong>Encargados de familia</strong>
    <span>Registra a los encargados, vincúlalos con sus estudiantes y crea o restablece sus contraseñas (entran con su cédula). Al crear cuentas puedes descargar el Excel para entregarlas.</span>
    <div className="row-actions"><Link className="btn primary" href="/admin/encargados"><HeartHandshake size={16}/> Abrir encargados</Link></div></div></div>;
}
