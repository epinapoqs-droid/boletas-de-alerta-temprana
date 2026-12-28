'use client';

// Docentes de apoyo: ven y descargan las secciones de todo el colegio. Aquí no se cambia nada, y la base
// rechaza cualquier escritura de su cuenta. También la abren los auxiliares y la administración.
import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, FileDown, Search, X } from 'lucide-react';
import AppShell from '@/app/components/app-shell';
import PorGrado from '@/app/components/por-grado';
import { createClient } from '@/lib/supabase/client';
import { fechaLarga, nombrePeriodo } from '@/lib/asistencia';
import { aBoleta, type BoletaCompleta, type Detalle } from '@/lib/boleta-detalle';
import { ATO_DIMENSIONES } from '@/lib/ato-alertas';
import { resumirGrupo, type ParteAsistencia } from '@/lib/asistencia-json';

type Seccion = { id: string; nombre: string; nivel: string; guia: string; estudiantes: number };
type Estudiante = { id_externo: string; cedula: string; nombre: string };
type Hallado = { id: string; cedula: string; nombre_completo: string; seccion_id: string | null; seccion_nombre: string | null };
type Periodo = 0 | 1 | 2;

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await createClient().rpc(fn, args);
  if (error) {
    if (error.code === 'PGRST301') window.location.assign('/login');
    throw new Error(error.message || 'Ocurrió un error con la base de datos.');
  }
  return (data ?? []) as T;
}
const ALERTA = new Map(ATO_DIMENSIONES.flatMap(d => d.alertas.map(a => [a.codigo, a.descripcion] as const)));
const dia = (iso: string) => iso ? iso.split('-').reverse().join('/') : '—';
const mensaje = (e: unknown) => e instanceof Error ? e.message : 'Ocurrió un error.';

export default function ApoyoPage() {
  const [secciones, setSecciones] = useState<Seccion[] | null>(null);
  const [sel, setSel] = useState(''); const [periodo, setPeriodo] = useState<Periodo>(0);
  const [datos, setDatos] = useState<{ clave: string; estudiantes: Estudiante[]; asistencia: ParteAsistencia; boletas: BoletaCompleta[] } | null>(null);
  const [vista, setVista] = useState('estudiantes'); // «estudiantes», «boletas» o el id de un grupo (materia y docente)
  const [texto, setTexto] = useState(''); const [hallados, setHallados] = useState<Hallado[] | null>(null);
  const [error, setError] = useState(''); const [bajando, setBajando] = useState(false);
  const hoja = useRef<HTMLElement>(null);

  useEffect(() => {
    let vivo = true;
    rpc<Seccion[]>('apoyo_secciones').then(s => { if (vivo) setSecciones(s); }).catch(e => { if (vivo) { setError(mensaje(e)); setSecciones([]); } });
    return () => { vivo = false; };
  }, []);
  const clave = `${sel}|${periodo}`;
  useEffect(() => {
    if (!sel) return;
    let vivo = true;
    Promise.all([rpc<Estudiante[]>('apoyo_estudiantes', { p_seccion: sel }), rpc<ParteAsistencia>('exportar_asistencia', { p_seccion: sel, p_todas: true, p_periodo: periodo || null }), rpc<Detalle[]>('apoyo_boletas', { p_seccion: sel })])
      .then(([estudiantes, asistencia, b]) => { if (vivo) setDatos({ clave: `${sel}|${periodo}`, estudiantes, asistencia, boletas: b.map(aBoleta) }); }).catch(e => { if (vivo) setError(mensaje(e)); });
    return () => { vivo = false; };
  }, [sel, periodo]);

  const seccion = secciones?.find(s => s.id === sel);
  const listo = datos?.clave === clave ? datos : null;
  const grupo = listo?.asistencia.grupos.find(g => g.id === vista);
  const elegir = (id: string) => { setSel(id); setVista('estudiantes'); setError(''); if (window.innerWidth < 900) setTimeout(() => hoja.current?.scrollIntoView({ behavior: 'smooth' }), 50); };

  async function buscar() {
    if (texto.trim().length < 3) { setError('Escribe al menos 3 letras o números para buscar.'); return; }
    setError('');
    try { setHallados(await rpc<Hallado[]>('buscar_estudiantes', { p_texto: texto.trim() })); } catch (e) { setError(mensaje(e)); }
  }
  async function descargar(ruta: string, nombre: string) {
    setBajando(true); setError('');
    try {
      const r = await fetch(ruta, { cache: 'no-store' });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || 'No se pudo preparar el Excel.');
      const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a');
      a.href = url; a.download = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? nombre;
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (e) { setError(mensaje(e)); } finally { setBajando(false); }
  }

  return <AppShell active="apoyo">
    <div className="page-heading"><div><h1>Docentes de apoyo</h1><p>Consulta y descarga la información de cualquier sección. Desde aquí no se cambia nada.</p></div></div>
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button aria-label="Cerrar" onClick={() => setError('')}><X size={15}/></button></div>}

    <form className="panel ms-respaldo" onSubmit={e => { e.preventDefault(); void buscar(); }}>
      <label className="apoyo-buscar">Buscar un estudiante en todo el colegio<input type="search" value={texto} placeholder="Nombre o cédula" onChange={e => { setTexto(e.target.value); setHallados(null); }}/></label>
      <button className="btn primary"><Search size={17} aria-hidden="true"/> Buscar</button>
      {hallados && <div className="apoyo-hallados" aria-live="polite">{!hallados.length && <span>No encontré a nadie con ese nombre o cédula.</span>}
        {hallados.map(h => <button type="button" key={h.id} className="btn secondary" disabled={!h.seccion_id} onClick={() => { if (h.seccion_id) { elegir(h.seccion_id); setHallados(null); } }}>{h.nombre_completo} · {h.seccion_nombre ?? 'sin sección'}</button>)}</div>}
    </form>

    <div className="reg">
      <aside className="panel reg-secciones"><h2>Secciones</h2><div className="reg-lista">
        {!secciones && <span className="field-hint">Cargando…</span>}
        {secciones && <PorGrado lista={secciones} abierto={s => s.id === sel}>{g => g.map(s => <button key={s.id} aria-current={s.id === sel ? 'true' : undefined} onClick={() => elegir(s.id)}><strong>{s.nombre}</strong></button>)}</PorGrado>}
      </div></aside>

      {!seccion && <section className="panel reg-hoja"><div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><strong>Elige una sección</strong><span>Toca el grado y después la sección, o busca al estudiante arriba.</span></div></section>}
      {seccion && <section className="panel reg-hoja" ref={hoja} aria-busy={!listo}>
        <div className="reg-titulo"><div><h2>Sección {seccion.nombre}</h2><p>{seccion.estudiantes} estudiantes{seccion.guia ? ` · guía: ${seccion.guia}` : ''}</p></div>
          <div className="reg-controles"><select className="reg-select" aria-label="Período" value={periodo} onChange={e => setPeriodo(Number(e.target.value) as Periodo)}>{([0, 1, 2] as const).map(p => <option key={p} value={p}>{nombrePeriodo(p)}</option>)}</select>
            <button className="btn primary" disabled={bajando || !listo?.asistencia.grupos.length} onClick={() => void descargar(`/api/apoyo/excel?${new URLSearchParams({ seccion: sel, ...(periodo ? { periodo: String(periodo) } : {}) })}`, 'asistencia.xlsx')}><FileDown size={17} aria-hidden="true"/> {bajando ? 'Preparando…' : 'Descargar asistencia'}</button></div></div>
        <div className="reg-materias"><label>Ver <select value={grupo || vista === 'boletas' ? vista : 'estudiantes'} disabled={!listo} onChange={e => setVista(e.target.value)}><option value="estudiantes">Lista de estudiantes</option><option value="boletas">Boletas ATO ({listo?.boletas.length ?? 0})</option>
          {!!listo?.asistencia.grupos.length && <optgroup label="Asistencia por materia">{listo.asistencia.grupos.map(g => <option key={g.id} value={g.id}>{g.materia} · {g.docente}</option>)}</optgroup>}</select></label></div>
        {!listo ? <div className="empty-state"><span>Cargando la sección…</span></div> : vista === 'boletas'
          ? <div className="apoyo-boletas">{!listo.boletas.length && <div className="empty-state"><strong>Sin boletas ATO en esta sección</strong></div>}
            {listo.boletas.map(b => <details key={b.id} className="grado"><summary><strong>{b.first_name} {b.first_surname} {b.second_surname}</strong><span>{dia(b.registration_date)} · {b.status} · {b.alert_codes.length} {b.alert_codes.length === 1 ? 'alerta' : 'alertas'}</span></summary>
              <div className="grado-cuerpo"><button className="btn secondary small-btn" disabled={bajando} onClick={() => void descargar(`/api/boletas/${b.id}/excel`, 'boleta.xlsx')}><FileDown size={15} aria-hidden="true"/> Descargar boleta</button>
                <div><h3>Alertas</h3><ul>{b.alert_codes.map(c => <li key={c}>{c}. {ALERTA.get(c)}</li>)}</ul></div>
                {b.observations && <div><h3>Observaciones</h3><p>{b.observations}</p></div>}
                {b.actions.length > 0 && <div><h3>Plan de atención</h3><ul>{b.actions.map((a, i) => <li key={i}>{a.action}{a.responsible && ` · ${a.responsible}`}{a.start_date && ` · desde ${dia(a.start_date)}`}{a.end_date && ` hasta ${dia(a.end_date)}`}{a.referred_institution && ` · referido a ${a.referred_institution}`}{a.notes && `. ${a.notes}`}</li>)}</ul></div>}
                {b.contacts.length > 0 && <div><h3>Contactos con la familia</h3><ul>{b.contacts.map((c, i) => <li key={i}>{dia(c.contact_date)}{c.channel && ` · ${c.channel}`}{c.person && ` · ${c.person}`}{c.notes && `. ${c.notes}`}</li>)}</ul></div>}</div></details>)}</div>
          : !grupo
          ? <><div className="table-wrap"><table className="reg-tabla"><thead><tr><th>Estudiante</th><th>Cédula</th></tr></thead><tbody>{listo.estudiantes.map(e => <tr key={e.id_externo}><td><strong>{e.nombre}</strong></td><td>{e.cedula || '—'}</td></tr>)}</tbody></table></div>
            {!listo.asistencia.grupos.length && <p className="apoyo-nota">Todavía no hay listas de asistencia confirmadas en esta sección{periodo ? ` en el ${nombrePeriodo(periodo)}` : ''}.</p>}</>
          : <><p className="apoyo-nota">{grupo.sesiones.length} {grupo.sesiones.length === 1 ? 'lista confirmada' : 'listas confirmadas'}, la última el {fechaLarga(grupo.sesiones[grupo.sesiones.length - 1].fecha)}. Se cuentan lecciones, con la marca oficial. El detalle por día va en el Excel.</p>
            <div className="table-wrap"><table className="reg-tabla"><thead><tr><th>Estudiante</th><th>Lecciones</th><th title="Presente">P</th><th title="Tardía">T</th><th title="Ausencia injustificada">AI</th><th title="Justificada">J</th><th title="Escapada">E</th><th>Ausentismo</th></tr></thead><tbody>
              {resumirGrupo(grupo).map((r, i) => <tr key={i}><td><strong>{r.nombre}</strong></td><td>{r.lecciones}</td><td>{r.presentes}</td><td>{r.tardias}</td><td>{r.ai}</td><td>{r.justificadas}</td><td>{r.escapadas}</td>
                <td>{r.nota === 4 ? <span className="status-pill status-amber">{r.ausentismo.toFixed(2)} %</span> : `${r.ausentismo.toFixed(2)} %`}</td></tr>)}</tbody></table></div></>}
      </section>}
    </div>
  </AppShell>;
}
