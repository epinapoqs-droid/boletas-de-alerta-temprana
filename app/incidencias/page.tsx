// @skill: incidencias-con-reglamento
/*
 * ÍNDICE: busca «MARK» y el título. Lo escribe scripts/mapa-codigo.mjs.
 * - Tipos y utilidades
 * - Pantalla de incidencias: estado y carga
 * - Registrar y anular
 * - Filtros y lista
 */
'use client';

// Incidencias disciplinarias con el catálogo de faltas del REAC 2026 (artículos 143 y 152–157).
// La base calcula la categoría y el rebajo; con faltas Graves o más, la app sugiere la boleta ATO.
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import Link from 'next/link';
import { AlertTriangle, Ban, Check, Gavel, Plus, Search, ShieldAlert, Users, X } from 'lucide-react';
import AppShell from '@/app/components/app-shell';
import { createClient } from '@/lib/supabase/client';
import { CATEGORIAS, COLOR_CATEGORIA, type Categoria } from '@/lib/faltas-reac';

// MARK: Tipos y utilidades
type Falta = { codigo: string; categoria: Categoria; descripcion: string; ejemplos: string[]; rebajo_conducta: number; suspension: boolean; dias_suspension: number | null; accion_correctiva: string; articulo: number };
type Estudiante = { id: string; first_name: string; first_surname: string; second_surname: string; section_id: string; section_name: string; student_number: string };
type Incidencia = {
  id: string; fecha: string; categoria: Categoria; rebajo_conducta: number; detalle: string; estado: 'registrada' | 'anulada';
  anulada_motivo: string | null; estudiante_id: string; docente_id: string | null; falta_codigo: string; creado_en: string;
  estudiantes: { nombre_completo: string } | null; secciones: { nombre: string } | null; docente: { nombre_completo: string } | null;
};
type Resultado = { id: string; categoria: Categoria; rebajo_conducta: number; sugerir_boleta: boolean; boleta_abierta: string | null };

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' });
const fechaCorta = (f: string) => new Date(`${f}T12:00:00`).toLocaleDateString('es-CR', { day: 'numeric', month: 'short', year: 'numeric' });
const nombreEst = (e: Estudiante) => `${[e.first_surname, e.second_surname].filter(Boolean).join(' ')}, ${e.first_name}`;

function Pill({ c }: { c: Categoria }) {
  const k = COLOR_CATEGORIA[c];
  return <span className="cat-pill" style={{ background: k.bg, color: k.text, borderColor: k.border }}><i style={{ background: k.dot }} />{c}</span>;
}

// MARK: Pantalla de incidencias: estado y carga
export default function IncidenciasPage() {
  const [faltas, setFaltas] = useState<Falta[]>([]); const [estudiantes, setEstudiantes] = useState<Estudiante[]>([]);
  const [lista, setLista] = useState<Incidencia[] | null>(null); const [yo, setYo] = useState<{ id: string; admin: boolean } | null>(null);
  const [error, setError] = useState(''); const [aviso, setAviso] = useState(''); const [ocupado, setOcupado] = useState(false); const [recargar, setRecargar] = useState(0);
  const [buscar, setBuscar] = useState(''); const [fSeccion, setFSeccion] = useState(''); const [fCat, setFCat] = useState<Categoria | ''>(''); const [verAnuladas, setVerAnuladas] = useState(false);
  // Formulario
  const [abierto, setAbierto] = useState(false); const [seccion, setSeccion] = useState(''); const [est, setEst] = useState('');
  const [fecha, setFecha] = useState(hoy()); const [cat, setCat] = useState<Categoria>('Muy Leve'); const [falta, setFalta] = useState(''); const [detalle, setDetalle] = useState('');
  const [resultado, setResultado] = useState<(Resultado & { estudiante: string; nombre: string; nota: string }) | null>(null);
  const [anular, setAnular] = useState<Incidencia | null>(null); const [motivo, setMotivo] = useState('');

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const sb = createClient();
      const [{ data: u }, fr, er] = await Promise.all([
        sb.auth.getUser(),
        sb.from('faltas_reac').select('codigo, categoria, descripcion, ejemplos, rebajo_conducta, suspension, dias_suspension, accion_correctiva, articulo').eq('activa', true).order('orden'),
        fetch('/api/students').then(r => r.ok ? r.json() : []),
      ]);
      const doc = u.user ? await sb.from('docentes').select('id, es_admin').eq('auth_user_id', u.user.id).maybeSingle() : null;
      if (!vivo) return;
      if (fr.error) { setError(fr.error.message.includes('faltas_reac') ? 'Las incidencias todavía no están activadas en la base de datos.' : fr.error.message); setLista([]); return; }
      setFaltas((fr.data ?? []) as Falta[]); setEstudiantes(er as Estudiante[]);
      if (doc?.data) setYo({ id: doc.data.id, admin: doc.data.es_admin });
      // Atajos: ?nueva=1 abre el formulario; ?estudiante=<id> lo abre con el estudiante elegido.
      const q = new URLSearchParams(window.location.search); const pre = (er as Estudiante[]).find(x => x.id === q.get('estudiante'));
      if (q.get('nueva') === '1' || pre) { setSeccion(pre?.section_id ?? ''); setEst(pre?.id ?? ''); setAbierto(true); window.history.replaceState(null, '', '/incidencias'); }
    })();
    return () => { vivo = false; };
  }, []);

  useEffect(() => {
    let vivo = true;
    void createClient().from('incidencias')
      .select('id, fecha, categoria, rebajo_conducta, detalle, estado, anulada_motivo, estudiante_id, docente_id, falta_codigo, creado_en, estudiantes(nombre_completo), secciones(nombre), docente:docentes!incidencias_docente_id_fkey(nombre_completo)')
      .order('fecha', { ascending: false }).order('creado_en', { ascending: false }).limit(1000)
      .then(({ data, error: e }) => { if (!vivo) return; if (e) { if (!e.message.includes('incidencias')) setError(e.message); setLista([]); return; } setLista((data ?? []) as unknown as Incidencia[]); });
    return () => { vivo = false; };
  }, [recargar]);

  useEffect(() => { if (!aviso && !error) return; const t = setTimeout(() => { setAviso(''); setError(''); }, 5000); return () => clearTimeout(t); }, [aviso, error]);

  const porCodigo = useMemo(() => new Map(faltas.map(f => [f.codigo, f])), [faltas]);
  const secciones = useMemo(() => [...new Map(estudiantes.map(e => [e.section_id, e.section_name])).entries()].sort((a, b) => a[1].localeCompare(b[1], 'es', { numeric: true })), [estudiantes]);
  const deSeccion = estudiantes.filter(e => !seccion || e.section_id === seccion);
  const filtradas = (lista ?? []).filter(i => (verAnuladas || i.estado === 'registrada') && (!fCat || i.categoria === fCat)
    && (!fSeccion || estudiantes.find(e => e.id === i.estudiante_id)?.section_id === fSeccion)
    && (!buscar || (i.estudiantes?.nombre_completo ?? '').toLowerCase().includes(buscar.toLowerCase())));
  const vigentes = (lista ?? []).filter(i => i.estado === 'registrada');
  const acumulado = est ? vigentes.filter(i => i.estudiante_id === est).reduce((n, i) => n + i.rebajo_conducta, 0) : 0;
  const elegida = porCodigo.get(falta);

  // MARK: Registrar y anular
  function nueva() { setSeccion(fSeccion); setEst(''); setFecha(hoy()); setCat('Muy Leve'); setFalta(''); setDetalle(''); setResultado(null); setAbierto(true); }
  async function guardar(ev: FormEvent) {
    ev.preventDefault();
    if (!est) { setError('Elige al estudiante.'); return; }
    if (!falta) { setError('Elige la falta del catálogo.'); return; }
    setOcupado(true);
    const { data, error: e } = await createClient().rpc('registrar_incidencia', { p: { estudiante_id: est, falta_codigo: falta, fecha, detalle } });
    setOcupado(false);
    if (e) { setError(e.message); return; }
    const r = data as Resultado; const e2 = estudiantes.find(x => x.id === est);
    setRecargar(n => n + 1);
    if (r.sugerir_boleta) {
      const f = porCodigo.get(falta);
      setResultado({ ...r, estudiante: est, nombre: e2 ? `${e2.first_name} ${e2.first_surname}` : 'el estudiante', nota: `Incidencia ${fecha}: falta ${r.categoria.toLowerCase()} (art. ${f?.articulo}) — ${f?.descripcion ?? ''}`.slice(0, 480) });
    } else { setAbierto(false); setAviso(`Incidencia registrada: falta ${r.categoria.toLowerCase()}, rebajo de ${r.rebajo_conducta} puntos.`); }
  }
  async function confirmarAnular(ev: FormEvent) {
    ev.preventDefault(); if (!anular) return;
    setOcupado(true);
    const { error: e } = await createClient().rpc('anular_incidencia', { p_id: anular.id, p_motivo: motivo });
    setOcupado(false);
    if (e) { setError(e.message); return; }
    setAnular(null); setMotivo(''); setAviso('Incidencia anulada. Queda en el historial y la familia ya no la ve.'); setRecargar(n => n + 1);
  }
  const enlaceBoleta = (r: NonNullable<typeof resultado>) => {
    const q = new URLSearchParams({ incidencia: '1', nota: r.nota });
    if (r.boleta_abierta) q.set('boleta', r.boleta_abierta); else q.set('estudiante', r.estudiante);
    return `/?${q.toString()}`;
  };

  return <AppShell active="incidencias">
    <div className="page-heading"><div><div className="eyebrow">CONDUCTA · REAC 2026</div><h1>Incidencias</h1><p>Registra las faltas según el Reglamento de Evaluación de los Aprendizajes. La categoría y el rebajo de conducta salen del catálogo. La familia verá la incidencia en su portal.</p></div>
      <div className="heading-actions"><button className="btn primary" onClick={nueva} disabled={!faltas.length}><Plus size={17}/> Registrar incidencia</button></div></div>

    {aviso && <div className="toast success"><Check size={17}/>{aviso}<button onClick={() => setAviso('')} aria-label="Cerrar"><X size={15}/></button></div>}
    {error && <div className="toast error"><AlertTriangle size={17}/>{error}<button onClick={() => setError('')} aria-label="Cerrar"><X size={15}/></button></div>}

    <div className="cat-resumen">{CATEGORIAS.map(c => { const n = vigentes.filter(i => i.categoria === c).length; const k = COLOR_CATEGORIA[c];
      return <button key={c} className={`cat-card ${fCat === c ? 'active' : ''}`} style={{ borderColor: fCat === c ? k.dot : undefined }} onClick={() => setFCat(fCat === c ? '' : c)}>
        <span className="cat-dot" style={{ background: k.dot }}/><strong>{n}</strong><small>{c}</small></button>; })}</div>

    <div className="panel directory-panel">
      {/* MARK: Filtros y lista */}
      <div className="toolbar">
        <label className="search-field"><Search size={16}/><input value={buscar} onChange={e => setBuscar(e.target.value)} placeholder="Buscar estudiante" aria-label="Buscar estudiante"/></label>
        <label className="filter-select"><Users size={15}/><select value={fSeccion} onChange={e => setFSeccion(e.target.value)} aria-label="Sección"><option value="">Todas mis secciones</option>{secciones.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
        <label className="enc-check"><input type="checkbox" checked={verAnuladas} onChange={e => setVerAnuladas(e.target.checked)}/> Ver anuladas</label>
        <span className="result-count">{filtradas.length} incidencia(s)</span>
      </div>
      {lista === null ? <div className="empty-state">Cargando…</div> : filtradas.length === 0 ?
        <div className="empty-state"><div className="empty-icon"><Gavel size={22}/></div><strong>{vigentes.length ? 'Nada con esos filtros' : 'Sin incidencias registradas'}</strong><span>{vigentes.length ? 'Cambia la búsqueda o la categoría.' : 'Cuando ocurra una falta, regístrala aquí para llevar el seguimiento y el rebajo de conducta.'}</span></div> :
        <div className="table-wrap"><table className="tabla-inc"><thead><tr><th>FECHA</th><th>ESTUDIANTE</th><th>FALTA</th><th>CATEGORÍA</th><th>REBAJO</th><th>REGISTRÓ</th><th></th></tr></thead><tbody>
          {filtradas.map(i => { const f = porCodigo.get(i.falta_codigo); const puede = i.estado === 'registrada' && yo && (yo.admin || yo.id === i.docente_id);
            return <tr key={i.id} className={i.estado === 'anulada' ? 'anulada' : ''}>
              <td>{fechaCorta(i.fecha)}</td>
              <td><strong>{i.estudiantes?.nombre_completo ?? '—'}</strong><small className="sub">{i.secciones?.nombre ?? ''}</small></td>
              <td className="col-falta"><span>{f?.descripcion ?? i.falta_codigo}</span><small className="sub">Art. {f?.articulo}{i.detalle ? ` · ${i.detalle}` : ''}</small>{i.estado === 'anulada' && <small className="sub anulada-motivo">Anulada: {i.anulada_motivo}</small>}</td>
              <td><Pill c={i.categoria}/></td>
              <td><strong className="rebajo">−{i.rebajo_conducta}</strong></td>
              <td>{i.docente?.nombre_completo ?? '—'}</td>
              <td>{puede && <button className="icon-button danger-icon" title="Anular" aria-label="Anular incidencia" onClick={() => { setAnular(i); setMotivo(''); }}><Ban size={16}/></button>}</td>
            </tr>; })}
        </tbody></table></div>}
    </div>
    <div className="privacy-note"><span className="privacy-dot"/><span><strong>Quién las ve:</strong> los docentes de la sección del estudiante, la administración y la familia (en su portal, sin el nombre de quien la registró). Las incidencias no se borran: si hubo un error, se anulan con un motivo.</span></div>

    {abierto && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !ocupado) setAbierto(false); }}>
      {!resultado ? <form className="modal boleta-modal" onSubmit={guardar}>
        <div className="modal-head"><div><div className="eyebrow">NUEVA INCIDENCIA</div><h2>Registrar una falta</h2><p>Elige al estudiante y la falta del catálogo del REAC 2026.</p></div><button type="button" className="icon-button" onClick={() => setAbierto(false)} aria-label="Cerrar"><X size={18}/></button></div>
        <div className="modal-body">
          <div className="boleta-ident-grid inc-ident">
            <label>Sección<select value={seccion} onChange={e => { setSeccion(e.target.value); setEst(''); }}><option value="">Todas</option>{secciones.map(([id, n]) => <option key={id} value={id}>{n}</option>)}</select></label>
            <label>Estudiante<select required value={est} onChange={e => setEst(e.target.value)}><option value="">Selecciona…</option>{deSeccion.map(e => <option key={e.id} value={e.id}>{nombreEst(e)}{seccion ? '' : ` · ${e.section_name}`}</option>)}</select></label>
            <label>Fecha<input type="date" required max={hoy()} value={fecha} onChange={e => setFecha(e.target.value)}/></label>
          </div>
          {est && <p className="inc-acumulado">Rebajo acumulado de este estudiante (incidencias vigentes): <strong>{acumulado} puntos</strong></p>}
          <div className="form-section-title"><span>1</span><div><strong>Categoría de la falta</strong><small>Del REAC 2026, artículos 152 a 157</small></div></div>
          <div className="cat-tabs" role="tablist">{CATEGORIAS.map(c => { const k = COLOR_CATEGORIA[c];
            return <button type="button" role="tab" aria-selected={cat === c} key={c} className={cat === c ? 'active' : ''} style={cat === c ? { background: k.bg, color: k.text, borderColor: k.dot } : undefined} onClick={() => { setCat(c); setFalta(''); }}>{c}</button>; })}</div>
          <div className="form-section-title"><span>2</span><div><strong>Falta</strong><small>Toca la que corresponde</small></div></div>
          <div className="faltas-lista">{faltas.filter(f => f.categoria === cat).map(f =>
            <label key={f.codigo} className={`falta-op ${falta === f.codigo ? 'checked' : ''}`}>
              <input type="radio" name="falta" value={f.codigo} checked={falta === f.codigo} onChange={() => setFalta(f.codigo)}/>
              <span className="falta-texto"><strong>{f.descripcion}</strong>{f.ejemplos.length > 0 && <small>Ej.: {f.ejemplos.join(' · ')}</small>}</span>
              <span className="falta-rebajo">−{f.rebajo_conducta}</span>
            </label>)}</div>
          {elegida && <div className="falta-accion"><ShieldAlert size={16}/><span><strong>Acción correctiva (art. {elegida.articulo}):</strong> {elegida.accion_correctiva}{elegida.suspension && elegida.dias_suspension ? ` Puede llevar suspensión de hasta ${elegida.dias_suspension} días.` : ''}</span></div>}
          <label className="textarea-label inc-detalle">Qué pasó (opcional)<textarea rows={3} maxLength={3000} value={detalle} onChange={e => setDetalle(e.target.value)} placeholder="Describe los hechos de forma breve y objetiva."/><small className="field-hint">La familia verá este texto. No escribas nombres de otros estudiantes.</small></label>
        </div>
        <div className="modal-footer"><button type="button" className="btn secondary" onClick={() => setAbierto(false)}>Cancelar</button><button className="btn primary" type="submit" disabled={ocupado || !falta || !est}>{ocupado ? 'Guardando…' : <><Check size={16}/> Registrar incidencia</>}</button></div>
      </form> :
      <div className="modal student-modal" role="dialog" aria-modal="true">
        <div className="modal-head"><div><div className="eyebrow">INCIDENCIA REGISTRADA</div><h2>¿Abrir una boleta ATO?</h2><p>Se registró una falta {resultado.categoria.toLowerCase()} para {resultado.nombre} (rebajo de {resultado.rebajo_conducta} puntos).</p></div></div>
        <div className="modal-body"><div className="sugerencia-ato"><ShieldAlert size={22}/><p>Las faltas graves suelen ser una señal de riesgo. {resultado.boleta_abierta ? 'Este estudiante ya tiene una boleta abierta: puedes agregarle la alerta 13 (conductas agresivas o disruptivas) y anotar la incidencia.' : 'Puedes abrir una boleta con la alerta 13 (conductas agresivas o disruptivas) ya marcada y la incidencia anotada. Tú decides si la guardas.'}</p></div></div>
        <div className="modal-footer"><button className="btn secondary" onClick={() => { setAbierto(false); setResultado(null); setAviso('Incidencia registrada.'); }}>Ahora no</button>
          <Link className="btn primary" href={enlaceBoleta(resultado)}><ShieldAlert size={16}/> {resultado.boleta_abierta ? 'Agregar a la boleta abierta' : 'Abrir boleta nueva'}</Link></div>
      </div>}
    </div>}

    {anular && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAnular(null); }}><form className="modal student-modal" onSubmit={confirmarAnular}>
      <div className="modal-head"><div><div className="eyebrow">ANULAR INCIDENCIA</div><h2>{anular.estudiantes?.nombre_completo}</h2><p>{fechaCorta(anular.fecha)} · {porCodigo.get(anular.falta_codigo)?.descripcion}</p></div></div>
      <div className="modal-body"><label>Motivo de la anulación<textarea required minLength={5} maxLength={500} rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Por ejemplo: se registró al estudiante equivocado."/></label><p className="field-hint">No se borra: queda en el historial con el motivo, y la familia deja de verla.</p></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={() => setAnular(null)}>Cancelar</button><button className="btn primary" type="submit" disabled={ocupado}>{ocupado ? 'Anulando…' : <><Ban size={16}/> Anular</>}</button></div>
    </form></div>}
  </AppShell>;
}
