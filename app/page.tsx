'use client';

import { Suspense, useEffect, useMemo, useState } from 'react';
import type { CSSProperties, FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/app/components/app-shell';
import { Activity, AlertTriangle, ClipboardCheck, Mail, FileClock, FolderSync, History, ArrowDownToLine, ArrowLeftRight, BookOpen, Check, ChevronDown, ChevronRight, ClipboardList, Filter, HeartHandshake, KeyRound, LayoutDashboard, LogOut, Plus, Search, Settings2, ShieldAlert, Gavel, Trash2, UserCog, UserPlus, Users, X } from 'lucide-react';
import { ATO_DIMENSIONES, ATO_ESTADOS } from '@/lib/ato-alertas';
import { createClient } from '@/lib/supabase/client';
import { EMPTY_STUDENT, STUDENT_FIELDS } from '@/lib/student-fields';
import type { StudentInput } from '@/lib/student-fields';

type Section = { id: string; name: string; grade: string; school_year: string; student_count: number; boleta_count: number };
type Student = StudentInput & { id: string; section_id: string; section_name: string; grade: string; school_year: string };
type Boleta = { id: string; registration_date: string; status: string; observations: string; student_id: string; first_name: string; first_surname: string; second_surname: string; student_number: string; section_id: string; section_name: string; grade: string; school_year: string; alert_count: number };
type ActionRow = { action: string; start_date: string; end_date: string; responsible: string; notes: string; referred_institution: string };
type ContactRow = { contact_date: string; channel: string; person: string; notes: string };
type StudentForm = StudentInput & { section_id: string };
type Me = { nombre: string; correo: string; es_admin: boolean; tipo_personal?: string; puede_crear_estudiantes: boolean; puede_ver_historial?: boolean; puede_respaldar?: boolean; respaldo?: { dias: number | null; aviso: boolean } | null; colegio: string; avisos_asistencia?: number; es_auxiliar?: boolean; buzon_no_leidos?: number };
type HistorialAto = { boleta_id: string; id_externo: string | null; fecha_registro: string; estado: string; seccion: string; nivel: string; anio: number | null; total_alertas: number };
type SeccionColegio = { id: string; nombre: string; nivel: string; anio: number };
type Elegible = { id: string; nombre: string; nivel: string; guia: string; estudiantes: number; mia: boolean; soy_guia: boolean };
type Hallado = { id: string; id_externo: string; cedula: string; nombre_completo: string; seccion_id: string | null; seccion_nombre: string | null };
const NUEVO_ESTUDIANTE = { seccion_id: '', nombre: '', apellido1: '', apellido2: '', cedula: '', fecha_nacimiento: '', telefono: '', correo: '', direccion: '', encargado_nombre: '', encargado_telefono: '', encargado_correo: '' };
const CAMPOS_NUEVO: [keyof typeof NUEVO_ESTUDIANTE, string, boolean][] = [['nombre','Nombre',true],['apellido1','Primer apellido',true],['apellido2','Segundo apellido',false],['cedula','Cédula / identificación',false],['fecha_nacimiento','Fecha de nacimiento',false],['telefono','Teléfono del estudiante',false],['correo','Correo del estudiante',false],['encargado_nombre','Nombre del encargado',false],['encargado_telefono','Teléfono del encargado',false],['encargado_correo','Correo del encargado',false],['direccion','Dirección',false]];
const now = new Date(); const today = [now.getFullYear(), String(now.getMonth()+1).padStart(2,'0'), String(now.getDate()).padStart(2,'0')].join('-');
const emptyAction = (): ActionRow => ({ action: '', start_date: '', end_date: '', responsible: '', notes: '', referred_institution: '' });
const emptyContact = (): ContactRow => ({ contact_date: today, channel: '', person: '', notes: '' });

class ApiError extends Error { constructor(message: string, public status: number, public code?: string) { super(message); } }
async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init); const data = await response.json().catch(() => ({}));
  if (response.status === 401) { window.location.href = '/login'; throw new ApiError('Tu sesión terminó.', 401); }
  if (!response.ok) throw new ApiError(data.error || 'Ocurrió un error.', response.status, data.code);
  return data as T;
}
const initialsOf = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]?.toUpperCase()).join('') || 'D';

type Cargado = { ok: true; me: Me; sections: Section[]; students: Student[]; boletas: Boleta[]; colegio: SeccionColegio[]; elegibles: Elegible[] } | { ok: false; noDocente: boolean; familia?: boolean; error: string };
// Pide todo lo que muestra la pantalla. No toca el estado de React: eso lo hace aplicar().
async function cargarDatos(): Promise<Cargado> {
  try {
    // Una sola llamada (antes 6): /api/inicio comprueba la sesión una vez y trae todo en paralelo.
    const r = await api<{ me: Me; sections: Section[]; students: Student[]; boletas: Boleta[]; colegio: SeccionColegio[]; elegibles: Elegible[] }>('/api/inicio');
    return { ok: true, ...r };
  } catch (e) {
    const noDocente = e instanceof ApiError && e.code === 'NO_DOCENTE';
    // Un encargado de familia que entra por aquí va a su portal.
    if (noDocente) { const { error } = await createClient().rpc('familia_yo'); if (!error) return { ok: false, noDocente, familia: true, error: '' }; }
    return { ok: false, noDocente, error: e instanceof Error ? e.message : 'No se pudieron cargar los datos.' };
  }
}

type Tab = 'home' | 'boletas' | 'students' | 'traslados' | 'sections';
const TABS: Tab[] = ['home', 'boletas', 'students', 'traslados', 'sections'];
// Alerta 13 del ATO: «Conductas agresivas o disruptivas». Se marca al abrir una boleta desde una incidencia.
const ALERTA_CONDUCTA = 13;

// useSearchParams necesita un límite de Suspense para que la página se pueda compilar.
export default function Page() { return <Suspense fallback={null}><Home /></Suspense>; }

function Home() {
  // La pestaña vive en la dirección (/?v=boletas): el menú común, el botón Atrás y los enlaces la abren directo.
  const params = useSearchParams(); const router = useRouter();
  const v = params.get('v') as Tab | null; const tab: Tab = v && TABS.includes(v) ? v : 'home';
  const setTab = (k: Tab) => router.push(k === 'home' ? '/' : `/?v=${k}`, { scroll: false });
  const [sections, setSections] = useState<Section[]>([]); const [students, setStudents] = useState<Student[]>([]); const [boletas, setBoletas] = useState<Boleta[]>([]);
  const [loading, setLoading] = useState(true); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const [studentSearch, setStudentSearch] = useState(''); const [boletaSearch, setBoletaSearch] = useState(''); const [sectionFilter, setSectionFilter] = useState('');
  const [showStudentForm, setShowStudentForm] = useState(false); const [studentEditing, setStudentEditing] = useState<string | null>(null);
  const [studentForm, setStudentForm] = useState<StudentForm>({ ...EMPTY_STUDENT, section_id: '' });
  const [colegio, setColegio] = useState<SeccionColegio[]>([]); const [elegibles, setElegibles] = useState<Elegible[]>([]); const [filtroElegir, setFiltroElegir] = useState(''); const [cambiando, setCambiando] = useState('');
  const [busqueda, setBusqueda] = useState(''); const [hallados, setHallados] = useState<Hallado[] | null>(null); const [buscando, setBuscando] = useState(false);
  const [mover, setMover] = useState<Hallado | null>(null); const [destino, setDestino] = useState(''); const [motivo, setMotivo] = useState('');
  const [nuevoOpen, setNuevoOpen] = useState(false); const [nuevoForm, setNuevoForm] = useState({ ...NUEVO_ESTUDIANTE });
  const [me, setMe] = useState<Me | null>(null); const [noDocente, setNoDocente] = useState('');
  // Personal de soporte: el único que asigna secciones y materias (los docentes ya no las eligen).
  const esSoporte = !!(me?.es_admin || me?.es_auxiliar || me?.tipo_personal === 'administrativo');
  const [historial, setHistorial] = useState<{ estudiante: string; filas: HistorialAto[] | null } | null>(null);
  const [boletaFormOpen, setBoletaFormOpen] = useState(false); const [boletaEditing, setBoletaEditing] = useState<string | null>(null);
  const [boletaSectionId, setBoletaSectionId] = useState(''); const [boletaStudentId, setBoletaStudentId] = useState('');
  const [registrationDate, setRegistrationDate] = useState(today); const [boletaStatus, setBoletaStatus] = useState<(typeof ATO_ESTADOS)[number]>('Activada');
  const [activationDate, setActivationDate] = useState(''); const [closureDate, setClosureDate] = useState(''); const [observations, setObservations] = useState('');
  const [alertCodes, setAlertCodes] = useState<number[]>([]); const [actions, setActions] = useState<ActionRow[]>([]); const [contacts, setContacts] = useState<ContactRow[]>([]); const [expandedDimensions, setExpandedDimensions] = useState<string[]>([]); const [saving, setSaving] = useState(false);

  function aplicar(r: Cargado) {
    if (r.ok && r.me.tipo_personal === 'administrativo') { router.replace('/soporte'); return; }
    if (r.ok) { setMe(r.me); setSections(r.sections); setStudents(r.students); setBoletas(r.boletas); setColegio(r.colegio); setElegibles(r.elegibles); }
    else if (r.familia) { window.location.replace('/familia'); return; }
    else if (r.noDocente) setNoDocente(r.error);
    else setError(r.error);
    setLoading(false);
  }
  async function loadAll() { aplicar(await cargarDatos()); }
  // Atajos: ?nueva=1 abre una boleta vacía; ?estudiante=<id> la abre para ese estudiante; ?boleta=<id> abre la boleta abierta.
  // Con &incidencia=1 viene de Incidencias: se marca la alerta 13 y se anota la falta en observaciones (el docente revisa y guarda).
  function abrirDesdeDireccion(r: Cargado) {
    if (!r.ok) return;
    const q = new URLSearchParams(window.location.search);
    const nota = q.get('nota')?.slice(0, 500) ?? ''; const desdeIncidencia = q.get('incidencia') === '1';
    const boleta = q.get('boleta'); const estudiante = q.get('estudiante');
    if (!boleta && !estudiante && q.get('nueva') !== '1') return;
    router.replace('/?v=boletas', { scroll: false });
    if (boleta) {
      void editBoleta(boleta).then(() => { if (desdeIncidencia) { setAlertCodes(c => c.includes(ALERTA_CONDUCTA) ? c : [...c, ALERTA_CONDUCTA]); if (nota) setObservations(o => o ? `${o}\n${nota}` : nota); notify('Se agregó la incidencia a la boleta abierta. Revisa y guarda.'); } });
      return;
    }
    const st = estudiante ? r.students.find(x => x.id === estudiante) : undefined;
    setBoletaEditing(null); setBoletaSectionId(st?.section_id || r.sections[0]?.id || ''); setBoletaStudentId(st?.id || ''); setHistorial(null);
    setRegistrationDate(today); setBoletaStatus('Activada'); setActivationDate(today); setClosureDate('');
    setObservations(desdeIncidencia ? nota : ''); setAlertCodes(desdeIncidencia ? [ALERTA_CONDUCTA] : []); setActions([]); setContacts([]);
    setExpandedDimensions(desdeIncidencia ? ['Convivencia Educativa'] : []); setBoletaFormOpen(true);
  }
  useEffect(() => { if (!message && !error) return; const t = setTimeout(() => { setMessage(''); setError(''); }, 4500); return () => clearTimeout(t); }, [message, error]);
  const filteredStudents = useMemo(() => students.filter(s => (!sectionFilter || String(s.section_id) === sectionFilter) && (!studentSearch || `${s.first_name} ${s.first_surname} ${s.second_surname} ${s.student_number} ${s.national_id}`.toLowerCase().includes(studentSearch.toLowerCase()))), [students, sectionFilter, studentSearch]);
  const filteredBoletas = useMemo(() => boletas.filter(b => (!sectionFilter || String(b.section_id) === sectionFilter) && (!boletaSearch || `${b.first_name} ${b.first_surname} ${b.second_surname} ${b.student_number}`.toLowerCase().includes(boletaSearch.toLowerCase()))), [boletas, sectionFilter, boletaSearch]);
  function notify(text: string) { setError(''); setMessage(text); }
  function fail(text: string) { setMessage(''); setError(text); }

  function openStudent(student: Student) {
    setStudentEditing(student.id); const { id: _id, section_name: _sn, grade: _g, school_year: _y, ...rest } = student; setStudentForm({ ...EMPTY_STUDENT, ...rest });
    setShowStudentForm(true);
  }
  async function saveStudent(event: FormEvent) {
    event.preventDefault(); if (!studentEditing) return;
    const contacto = Object.fromEntries(STUDENT_FIELDS.filter(([, , editable]) => editable).map(([field]) => [field, studentForm[field]]));
    try { await api(`/api/students/${studentEditing}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(contacto) }); setShowStudentForm(false); notify('Datos de contacto actualizados.'); await loadAll(); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo guardar el estudiante.'); }
  }
  // Historial ATO (consulta oculta): solo se pide si el docente tiene el permiso; la base lo vuelve a revisar.
  function cargarHistorial(estudianteId: string) {
    if (!me?.puede_ver_historial || !estudianteId) { setHistorial(null); return; }
    setHistorial({ estudiante: estudianteId, filas: null });
    api<HistorialAto[]>(`/api/students/${estudianteId}/historial-ato`)
      .then(filas => setHistorial(cur => cur?.estudiante === estudianteId ? { estudiante: estudianteId, filas } : cur))
      .catch(() => setHistorial(null));
  }
  function resetBoleta() {
    setBoletaEditing(null); setBoletaSectionId(sectionFilter || sections[0]?.id || ''); setBoletaStudentId(''); setHistorial(null); setRegistrationDate(today); setBoletaStatus('Activada'); setActivationDate(today); setClosureDate(''); setObservations(''); setAlertCodes([]); setActions([]); setContacts([]); setExpandedDimensions([]); setBoletaFormOpen(true);
  }
  async function editBoleta(id: string) {
    try { const d = await api<Record<string, unknown> & { alert_codes: number[]; actions: ActionRow[]; contacts: ContactRow[] }>(`/api/boletas/${id}`); setBoletaEditing(id); setBoletaSectionId(String(d.section_id)); setBoletaStudentId(String(d.student_id)); cargarHistorial(String(d.student_id)); setRegistrationDate(String(d.registration_date || today)); setBoletaStatus(d.status as (typeof ATO_ESTADOS)[number]); setActivationDate(String(d.activation_date || '')); setClosureDate(String(d.closure_date || '')); setObservations(String(d.observations || '')); setAlertCodes(d.alert_codes || []); setActions(d.actions || []); setContacts(d.contacts || []); setBoletaFormOpen(true); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo abrir la boleta.'); }
  }
  async function saveBoleta(event: FormEvent) {
    event.preventDefault(); if (!boletaStudentId) { fail('Selecciona un estudiante.'); return; } if (!alertCodes.length) { fail('Selecciona al menos una alerta.'); return; }
    setSaving(true); const body = { section_id: boletaSectionId, student_id: boletaStudentId, registration_date: registrationDate, status: boletaStatus, observations, activation_date: activationDate, closure_date: closureDate, alert_codes: alertCodes, actions, contacts };
    try { await api(boletaEditing ? `/api/boletas/${boletaEditing}` : '/api/boletas', { method: boletaEditing ? 'PUT' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); setBoletaFormOpen(false); notify(boletaEditing ? 'Boleta actualizada.' : 'Boleta de alerta temprana guardada.'); await loadAll(); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo guardar la boleta.'); }
    finally { setSaving(false); }
  }
  async function deleteBoleta(boleta: Boleta) {
    if (!window.confirm(`¿Eliminar la boleta de ${boleta.first_name} ${boleta.first_surname}?`)) return;
    try { await api(`/api/boletas/${boleta.id}`, { method: 'DELETE' }); notify('Boleta marcada como eliminada.'); await loadAll(); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo eliminar la boleta.'); }
  }
  function downloadBoletaExcel(id: string) {
    const link = document.createElement('a'); link.href = `/api/boletas/${id}/excel`; link.download = ''; document.body.appendChild(link); link.click(); link.remove();
  }
  async function buscarEstudiantes(event?: FormEvent) {
    event?.preventDefault(); const q = busqueda.trim(); if (q.length < 2) { fail('Escribe al menos 2 letras del nombre, la cédula o el código.'); return; }
    setBuscando(true); try { setHallados(await api<Hallado[]>(`/api/students/buscar?q=${encodeURIComponent(q)}`)); } catch (e) { fail(e instanceof Error ? e.message : 'No se pudo buscar.'); } finally { setBuscando(false); }
  }
  function abrirMover(h: Hallado) { setMover(h); setDestino(''); setMotivo(''); }
  function moverDesdeLista(st: Student) { abrirMover({ id: st.id, id_externo: st.student_number, cedula: st.national_id, nombre_completo: [st.first_name, st.first_surname, st.second_surname].filter(Boolean).join(' '), seccion_id: st.section_id, seccion_nombre: st.section_name }); }
  async function guardarTraslado(event: FormEvent) {
    event.preventDefault(); if (!mover) return; if (!destino) { fail('Elige la sección nueva.'); return; }
    const nombreDestino = colegio.find(c => c.id === destino)?.nombre ?? '';
    if (!window.confirm(`¿Mover a ${mover.nombre_completo} de ${mover.seccion_nombre || 'sin sección'} a ${nombreDestino}? El cambio se ve enseguida para todos los docentes.`)) return;
    setSaving(true);
    try { await api('/api/students/trasladar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ estudiante_id: mover.id, seccion_id: destino, motivo }) }); setMover(null); notify(`${mover.nombre_completo} ahora está en ${nombreDestino}.`); await loadAll(); if (hallados) await buscarEstudiantes(); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo mover al estudiante.'); }
    finally { setSaving(false); }
  }
  async function guardarNuevo(event: FormEvent) {
    event.preventDefault(); setSaving(true);
    try { await api('/api/students', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(nuevoForm) }); setNuevoOpen(false); notify(`Estudiante ${nuevoForm.nombre} ${nuevoForm.apellido1} agregado a ${colegio.find(c => c.id === nuevoForm.seccion_id)?.nombre ?? 'la sección'}.`); setNuevoForm({ ...NUEVO_ESTUDIANTE }); await loadAll(); }
    catch (e) { fail(e instanceof Error ? e.message : 'No se pudo crear el estudiante.'); }
    finally { setSaving(false); }
  }
  async function marcarSeccion(e: Elegible) {
    if (e.soy_guia) { fail('Eres el docente guía de esta sección; eso solo lo cambia el administrador.'); return; }
    setCambiando(e.id);
    try { await api('/api/sections/elegir', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seccion_id: e.id, elegir: !e.mia }) }); notify(e.mia ? `Quitaste ${e.nombre} de tus secciones.` : `Agregaste ${e.nombre} a tus secciones.`); await loadAll(); }
    catch (err) { fail(err instanceof Error ? err.message : 'No se pudo cambiar la sección.'); }
    finally { setCambiando(''); }
  }
  function toggleAlert(code: number) { setAlertCodes(current => current.includes(code) ? current.filter(item => item !== code) : [...current, code]); }

  // Carga inicial (va después de las funciones que usa).
  useEffect(() => { let vivo = true; void cargarDatos().then(r => { if (vivo) { aplicar(r); abrirDesdeDireccion(r); } }); return () => { vivo = false; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (noDocente) return <main className="login-shell"><div className="panel login-card no-docente"><div className="empty-icon"><AlertTriangle size={22}/></div><h1>Sin acceso a datos</h1><p>{noDocente}</p><form action="/auth/signout" method="post"><button className="btn secondary full-btn" type="submit"><LogOut size={16}/> Salir y usar otro correo</button></form></div></main>;

  return <AppShell active={tab} me={me}>
      {message && <div className="toast success"><Check size={17} />{message}<button onClick={() => setMessage('')}><X size={15} /></button></div>}{error && <div className="toast error"><AlertTriangle size={17} />{error}<button onClick={() => setError('')}><X size={15} /></button></div>}
      {tab === 'home' && (me?.avisos_asistencia ?? 0) > 0 && <div className="aviso-respaldo"><ShieldAlert size={17}/><span><strong>{me?.avisos_asistencia} aviso(s) de asistencia:</strong> se activaron boletas ATO por 3 ausencias seguidas. <Link href="/asistencia">Ver en Asistencia</Link></span></div>}{tab === 'home' && me?.respaldo?.aviso && <div className="aviso-respaldo"><AlertTriangle size={17}/><span>{me.respaldo.dias === null ? <><strong>Todavía no hay ningún respaldo completo guardado.</strong> Supabase gratis no guarda copias: haz uno para no perder información.</> : <><strong>El último respaldo completo es de hace {me.respaldo.dias} días.</strong> Conviene hacer uno al menos cada semana.</>}</span><Link className="btn primary small-btn" href="/respaldo"><FolderSync size={15}/> Respaldar ahora</Link></div>}
      {tab === 'home' && <><div className="page-heading"><div><div className="eyebrow">PANEL DE SEGUIMIENTO</div><h1>Buen día, {me?.nombre?.split(' ')[0] || 'docente'} <span>👋</span></h1><p>Organiza las alertas y el acompañamiento de tus estudiantes.</p></div></div><div className="acciones-rapidas" aria-label="Accesos rápidos">
        <button className="accion-card" onClick={resetBoleta}><span className="accion-icono rojo"><ShieldAlert size={22}/></span><strong>Nueva boleta ATO</strong><small>Registrar alertas y un plan de apoyo</small></button>
        <Link className="accion-card" href="/incidencias?nueva=1"><span className="accion-icono naranja"><Gavel size={22}/></span><strong>Registrar incidencia</strong><small>Falta del REAC con su rebajo</small></Link>
        <Link className="accion-card" href="/asistencia"><span className="accion-icono verde"><ClipboardCheck size={22}/></span><strong>Pasar asistencia</strong><small>Todos empiezan presentes</small></Link>
        <button className="accion-card" onClick={() => setTab('students')}><span className="accion-icono azul"><Users size={22}/></span><strong>Mis estudiantes</strong><small>Datos de contacto y sección</small></button>
      </div><div className="stats-grid"><Stat icon={<ShieldAlert size={20}/>} tone="red" label="Boletas registradas" value={boletas.length} note="en todas las secciones" number="01"/><Stat icon={<Users size={20}/>} tone="blue" label="Estudiantes" value={students.length} note="en tus secciones" number="02"/><Stat icon={<BookOpen size={20}/>} tone="gold" label="Secciones" value={sections.length} note="marcadas por ti" number="03"/><Stat icon={<Activity size={20}/>} tone="green" label="En seguimiento" value={boletas.filter(b => b.status === 'Activada' || b.status === 'En proceso').length} note="activadas o en proceso" number="04"/></div><div className="dashboard-grid"><div className="panel recent-panel"><div className="panel-head"><div><h2>Boletas recientes</h2><p>Últimos registros y seguimientos</p></div><button className="text-button" onClick={() => setTab('boletas')}>Ver todas <ChevronRight size={15}/></button></div>{loading ? <div className="empty-state">Cargando datos…</div> : boletas.length ? <BoletaTable rows={boletas.slice(0, 6)} onEdit={editBoleta} onDownload={downloadBoletaExcel}/> : <Empty icon={<ClipboardList size={24}/>} title="Aún no hay boletas" detail="Empieza creando una boleta para un estudiante de tu sección." action={<button className="btn primary small-btn" onClick={resetBoleta}><Plus size={15}/> Crear primera boleta</button>}/>}</div><div className="panel tips-panel"><div className="panel-head"><div><h2>Un registro claro ayuda</h2><p>Ten a mano estos datos</p></div><span className="soft-icon"><ClipboardList size={18}/></span></div><div className="tip-list"><Tip n="01" title="Identifica la señal" text="Selecciona las alertas observadas en la dimensión correspondiente."/><Tip n="02" title="Acuerda acciones" text="Registra responsables, fechas y formas de seguimiento."/><Tip n="03" title="Actualiza el proceso" text="Cambia el estado cuando haya nuevos avances o acuerdos."/></div><button className="tip-link" onClick={() => setTab('students')}>Ver mis estudiantes <ChevronRight size={15}/></button></div></div><div className="privacy-note"><span className="privacy-dot"/><span><strong>Versión web.</strong> Solo ves las secciones que marcaste en “Secciones” o de las que eres guía. Los estudiantes y secciones vienen de la base escolar del colegio; aquí puedes corregir los datos de contacto y mover estudiantes de sección.</span></div></>}

      {tab === 'traslados' && <><div className="page-heading"><div><div className="eyebrow">TRASLADOS</div><h1>Mover estudiantes</h1><p>Busca a cualquier estudiante del colegio y cámbialo de sección. El cambio se ve enseguida para todos los docentes.</p></div>{me?.puede_crear_estudiantes && <button className="btn primary" onClick={()=>{setNuevoForm({ ...NUEVO_ESTUDIANTE, seccion_id: sections[0]?.id || '' });setNuevoOpen(true);}}><UserPlus size={17}/> Nuevo estudiante</button>}</div>
        <div className="panel directory-panel"><form className="toolbar" onSubmit={buscarEstudiantes}><div className="search-field"><Search size={17}/><input placeholder="Nombre, apellidos, cédula o código del estudiante…" value={busqueda} onChange={e=>setBusqueda(e.target.value)}/></div><button className="btn primary small-btn" type="submit" disabled={buscando}>{buscando?'Buscando…':'Buscar'}</button><span className="result-count">{hallados ? `${hallados.length} encontrados${hallados.length===30?' (máx. 30)':''}` : ''}</span></form>
        <div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>CÉDULA</th><th>CÓDIGO</th><th>SECCIÓN ACTUAL</th><th/></tr></thead><tbody>{(hallados ?? []).map(h=><tr key={h.id}><td><strong>{h.nombre_completo}</strong></td><td>{h.cedula||'—'}</td><td>{h.id_externo}</td><td>{h.seccion_nombre||'Sin sección'}</td><td><div className="row-actions"><button className="btn secondary small-btn" onClick={()=>abrirMover(h)}><ArrowLeftRight size={15}/> Mover</button></div></td></tr>)}</tbody></table>
        {!hallados && <Empty icon={<ArrowLeftRight size={22}/>} title="Busca al estudiante que vas a mover" detail="Aquí solo se ven el nombre, la cédula y la sección. Sus datos de contacto y sus boletas los ve el docente de su sección."/>}
        {hallados && !hallados.length && <Empty icon={<Search size={22}/>} title="No encontré estudiantes" detail={me?.puede_crear_estudiantes ? 'Revisa cómo lo escribiste. Si es un estudiante nuevo, agrégalo con “Nuevo estudiante”.' : 'Revisa cómo lo escribiste. Si es un estudiante nuevo, pide al administrador que lo agregue.'}/>}</div></div>
        <div className="privacy-note"><span className="privacy-dot"/><span><strong>Al mover:</strong> se cierra su matrícula en la sección vieja (queda en el historial con la fecha y quién lo hizo) y se abre en la nueva. Sus boletas abiertas pasan a la sección nueva; las cerradas se quedan como historial.</span></div></>}

      {tab === 'sections' && <><Heading eyebrow="ORGANIZACIÓN ACADÉMICA" title="Secciones" detail={esSoporte ? 'Como personal de soporte puedes marcar abajo secciones para ti. Las de los docentes se asignan en el Panel de soporte.' : 'Tus secciones y materias las asigna soporte (administración, auxiliares o personal administrativo). Si falta alguna, pídesela a ellos.'}/><div className="panel section-list"><div className="panel-head"><div><h2>Mis secciones</h2><p>{sections.length} {sections.length===1?'sección':'secciones'}</p></div><span className="count-badge">{sections.length}</span></div>{sections.length ? <div className="section-cards">{sections.map(s=><div className="section-card" key={s.id}><div className="section-symbol"><BookOpen size={18}/></div><div className="section-copy"><strong>{s.name}</strong><span>{[s.grade,s.school_year].filter(Boolean).join(' · ')||'Sin nivel ni año'}{elegibles.find(e=>e.id===s.id)?.soy_guia?' · Guía':''}</span></div><div className="section-metrics"><span><Users size={14}/> {s.student_count}</span><span><ShieldAlert size={14}/> {s.boleta_count}</span></div></div>)}</div>:<Empty icon={<BookOpen size={22}/>} title="Todavía no tienes secciones" detail={esSoporte ? 'Marca en la lista de abajo las secciones que atiendes.' : 'Pide a soporte (administración o auxiliares) que te asigne tus secciones y materias.'}/>}</div>
        {esSoporte && <div className="panel directory-panel" style={{marginTop:15}}><div className="toolbar"><div className="search-field"><Search size={17}/><input placeholder="Buscar sección, nivel o docente guía…" value={filtroElegir} onChange={e=>setFiltroElegir(e.target.value)}/></div><span className="result-count">{elegibles.filter(e=>e.mia).length} marcadas de {elegibles.length}</span></div>
        <div className="table-wrap"><table><thead><tr><th/><th>SECCIÓN</th><th>NIVEL</th><th>DOCENTE GUÍA</th><th>ESTUDIANTES</th></tr></thead><tbody>{elegibles.filter(e=>!filtroElegir||`${e.nombre} ${e.nivel} ${e.guia}`.toLowerCase().includes(filtroElegir.toLowerCase())).map(e=><tr key={e.id}><td><input type="checkbox" aria-label={`Atiendo la sección ${e.nombre}`} checked={e.mia} disabled={e.soy_guia||cambiando===e.id} title={e.soy_guia?'Eres el guía de esta sección':''} onChange={()=>void marcarSeccion(e)}/></td><td><strong>{e.nombre}</strong>{e.soy_guia&&<span className="chip-admin">guía</span>}</td><td>{e.nivel||'—'}</td><td>{e.guia||'—'}</td><td>{e.estudiantes}</td></tr>)}</tbody></table>{!elegibles.length&&<Empty icon={<BookOpen size={22}/>} title="El colegio aún no tiene secciones" detail="El administrador las carga desde la base escolar."/>}</div></div>}</>}

      {tab === 'students' && <><div className="page-heading"><div><div className="eyebrow">DIRECTORIO</div><h1>Estudiantes</h1><p>Estudiantes matriculados en tus secciones. Puedes corregir sus datos de contacto o moverlos a otra sección.</p></div>{me?.puede_crear_estudiantes && <button className="btn primary" onClick={()=>{setNuevoForm({ ...NUEVO_ESTUDIANTE, seccion_id: sectionFilter || sections[0]?.id || '' });setNuevoOpen(true);}}><UserPlus size={17}/> Nuevo estudiante</button>}</div>
        <div className="panel directory-panel"><Toolbar search={studentSearch} setSearch={setStudentSearch} sectionFilter={sectionFilter} setSectionFilter={setSectionFilter} sections={sections} placeholder="Buscar por nombre o identificación…" count={`${filteredStudents.length} estudiantes`}/><div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>SECCIÓN</th><th>IDENTIFICACIÓN</th><th>TELÉFONO</th><th>ENCARGADO</th><th>TEL. ENCARGADO</th><th/></tr></thead><tbody>{filteredStudents.map(s=><tr key={s.id}><td><StudentName student={s}/></td><td>{s.section_name}</td><td>{s.national_id||'—'}</td><td>{s.student_phone||'—'}</td><td>{s.guardian_name||'—'}</td><td>{s.guardian_phone||'—'}</td><td><div className="row-actions"><button className="icon-button" aria-label="Mover de sección" title="Mover a otra sección" onClick={()=>moverDesdeLista(s)}><ArrowLeftRight size={15}/></button><button className="icon-button" aria-label="Editar contacto" title="Editar datos de contacto" onClick={()=>openStudent(s)}><Settings2 size={15}/></button></div></td></tr>)}</tbody></table>{!filteredStudents.length&&<Empty icon={<Users size={22}/>} title="No hay estudiantes para mostrar" detail={students.length ? 'Ningún estudiante coincide con la búsqueda.' : 'Tus secciones aún no tienen estudiantes matriculados.'}/>}</div></div>
      </>}

      {tab === 'boletas' && <><div className="page-heading"><div><div className="eyebrow">ALERTA TEMPRANA OPORTUNA</div><h1>Boletas</h1><p>Registra alertas, acciones de apoyo y contactos con la familia.</p></div><button className="btn primary" onClick={resetBoleta}><Plus size={17}/> Nueva boleta</button></div><div className="panel directory-panel"><Toolbar search={boletaSearch} setSearch={setBoletaSearch} sectionFilter={sectionFilter} setSectionFilter={setSectionFilter} sections={sections} placeholder="Buscar estudiante…" count={`${filteredBoletas.length} boletas`}/><BoletaTable rows={filteredBoletas} onEdit={editBoleta} onDelete={deleteBoleta} onDownload={downloadBoletaExcel}/>{!filteredBoletas.length&&<Empty icon={<ShieldAlert size={22}/>} title="No hay boletas para mostrar" detail="Registra la primera alerta temprana para un estudiante." />}</div></>}

    {showStudentForm&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowStudentForm(false);}}><form className="modal student-modal" onSubmit={saveStudent}><div className="modal-head"><div><div className="eyebrow">DIRECTORIO DE ESTUDIANTES</div><h2>Datos de contacto</h2><p>{sections.find(x=>x.id===studentForm.section_id)?.name ?? ''} · Los datos de identidad vienen del Registro y no se cambian aquí.</p></div><button type="button" className="icon-button" onClick={()=>setShowStudentForm(false)}><X size={19}/></button></div><div className="modal-body"><div className="student-form-grid">{STUDENT_FIELDS.map(([field,label,editable])=><label key={field} className={`${field==='address'||field==='notes'?'wide-field':''} ${editable?'':'readonly-field'}`}>{label}<input readOnly={!editable} disabled={!editable} type={field.includes('email')?'email':field==='birth_date'?'date':'text'} maxLength={field==='notes'?1000:300} value={studentForm[field]} onChange={e=>setStudentForm({...studentForm,[field]:e.target.value})}/></label>)}</div></div><div className="modal-footer"><button type="button" className="btn secondary" onClick={()=>setShowStudentForm(false)}>Cancelar</button><button className="btn primary" type="submit"><Check size={16}/> Guardar contacto</button></div></form></div>}

    {boletaFormOpen&&<div className="modal-backdrop boleta-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setBoletaFormOpen(false);}}><form className="modal boleta-modal" onSubmit={saveBoleta}><div className="modal-head"><div><div className="eyebrow">BOLETA DE ALERTA TEMPRANA OPORTUNA</div><h2>{boletaEditing?'Actualizar boleta':'Nueva boleta'}</h2><p>Registra las señales y define el acompañamiento.</p></div><button type="button" className="icon-button" onClick={()=>setBoletaFormOpen(false)}><X size={19}/></button></div><div className="modal-body">
      <FormSection n="01" title="Datos de identificación" detail="Estudiante y fechas del registro"/><div className="boleta-ident-grid"><label>Sección<select required value={boletaSectionId} onChange={e=>{setBoletaSectionId(e.target.value);setBoletaStudentId('');setHistorial(null);}}><option value="">Selecciona sección</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name} · {s.grade}</option>)}</select></label><label>Estudiante<select required value={boletaStudentId} onChange={e=>{setBoletaStudentId(e.target.value);cargarHistorial(e.target.value);}}><option value="">Selecciona estudiante</option>{students.filter(s=>s.section_id===boletaSectionId).map(s=><option key={s.id} value={s.id}>{studentLabel(s)}{s.student_number?` · ${s.student_number}`:''}</option>)}</select>{!students.length&&<small className="field-hint">Tus secciones aún no tienen estudiantes.</small>}</label><label>Fecha de registro<input type="date" required value={registrationDate} onChange={e=>setRegistrationDate(e.target.value)}/></label><label>Estado<select value={boletaStatus} onChange={e=>setBoletaStatus(e.target.value as (typeof ATO_ESTADOS)[number])}>{ATO_ESTADOS.map(s=><option key={s}>{s}</option>)}</select></label></div>
      {historial && historial.estudiante===boletaStudentId && (()=>{ const previas=(historial.filas??[]).filter(f=>f.boleta_id!==boletaEditing); return <div className="historial-ato"><div className="historial-ato-head"><History size={15}/><strong>{historial.filas===null?'Buscando boletas ATO anteriores…':previas.length?`Este estudiante ya tiene ${previas.length} boleta${previas.length===1?'':'s'} ATO`:'Este estudiante no tiene boletas ATO anteriores'}</strong><span>Consulta reservada</span></div>
        {previas.length>0&&<table><thead><tr><th>FECHA</th><th>BOLETA</th><th>ESTADO</th><th>SECCIÓN</th><th>ALERTAS</th></tr></thead><tbody>{previas.map(f=><tr key={f.boleta_id}><td>{f.fecha_registro}</td><td>{f.id_externo||'—'}</td><td>{f.estado}</td><td>{f.seccion}{f.anio?` · ${f.anio}`:''}</td><td>{f.total_alertas}</td></tr>)}</tbody></table>}</div>; })()}
      <FormSection n="02" title="Alertas identificadas" detail={`Selecciona una o varias señales · ${alertCodes.length} seleccionadas`}/><div className="dimensions-list">{ATO_DIMENSIONES.map((d,index)=>{const expanded=expandedDimensions.includes(d.nombre);const count=d.alertas.filter(a=>alertCodes.includes(a.codigo)).length;return <div className={`dimension-card ${expanded?'expanded':''}`} key={d.nombre} style={{'--dimension-color':d.color,'--dimension-bg':d.bgColor} as CSSProperties}><button type="button" className="dimension-head" onClick={()=>setExpandedDimensions(cur=>expanded?cur.filter(n=>n!==d.nombre):[...cur,d.nombre])}><span className="dimension-index">{String(index+1).padStart(2,'0')}</span><strong>{d.nombre}</strong>{count>0&&<span className="dimension-count">{count}</span>}<span className="dimension-total">{d.alertas.length} alertas</span>{expanded?<ChevronDown size={18}/>:<ChevronRight size={18}/>}</button>{expanded&&<div className="alert-grid">{d.alertas.map(a=><label className={`alert-option ${alertCodes.includes(a.codigo)?'checked':''}`} key={a.codigo}><input type="checkbox" checked={alertCodes.includes(a.codigo)} onChange={()=>toggleAlert(a.codigo)}/><span className="custom-check">{alertCodes.includes(a.codigo)&&<Check size={12}/>}</span><span className="alert-code">{String(a.codigo).padStart(2,'0')}</span><span>{a.descripcion}</span></label>)}</div>}</div>;})}</div>
      <FormSection n="03" title="Plan de acción y seguimiento" detail="Acuerdos, responsables y contactos"/><label className="textarea-label">Observaciones generales<textarea rows={3} value={observations} onChange={e=>setObservations(e.target.value)} placeholder="Describe la situación o información relevante…"/></label>
      <div className="repeat-head"><div><strong>Acciones de acompañamiento</strong><span>{actions.length} acciones</span></div><button type="button" className="btn secondary small-btn" onClick={()=>setActions([...actions,emptyAction()])}><Plus size={15}/> Agregar acción</button></div>{actions.map((a,i)=><div className="repeat-card" key={i}><RepeatHead label={`Acción ${i+1}`} onDelete={()=>setActions(actions.filter((_x,j)=>j!==i))}/><label>Acción<textarea rows={2} value={a.action} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,action:e.target.value}:x))} placeholder="Apoyo o medida acordada"/></label><div className="field-row"><label>Responsable<input value={a.responsible} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,responsible:e.target.value}:x))}/></label><label>Institución referida<input value={a.referred_institution} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,referred_institution:e.target.value}:x))}/></label></div><div className="field-row"><label>Fecha de inicio<input type="date" value={a.start_date} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,start_date:e.target.value}:x))}/></label><label>Fecha de seguimiento<input type="date" value={a.end_date} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,end_date:e.target.value}:x))}/></label></div><label>Notas<textarea rows={2} value={a.notes} onChange={e=>setActions(actions.map((x,j)=>j===i?{...x,notes:e.target.value}:x))}/></label></div>)}
      <div className="repeat-head"><div><strong>Contactos con la familia</strong><span>{contacts.length} contactos</span></div><button type="button" className="btn secondary small-btn" onClick={()=>setContacts([...contacts,emptyContact()])}><Plus size={15}/> Agregar contacto</button></div>{contacts.map((c,i)=><div className="repeat-card" key={i}><RepeatHead label={`Contacto ${i+1}`} onDelete={()=>setContacts(contacts.filter((_x,j)=>j!==i))}/><div className="field-row"><label>Fecha<input type="date" value={c.contact_date} onChange={e=>setContacts(contacts.map((x,j)=>j===i?{...x,contact_date:e.target.value}:x))}/></label><label>Medio de contacto<input placeholder="Llamada, reunión…" value={c.channel} onChange={e=>setContacts(contacts.map((x,j)=>j===i?{...x,channel:e.target.value}:x))}/></label></div><div className="field-row"><label>Persona contactada<input value={c.person} onChange={e=>setContacts(contacts.map((x,j)=>j===i?{...x,person:e.target.value}:x))}/></label><label>Comentarios<input value={c.notes} onChange={e=>setContacts(contacts.map((x,j)=>j===i?{...x,notes:e.target.value}:x))}/></label></div></div>)}
      <div className="field-row date-row"><label>Fecha de activación<input type="date" value={activationDate} onChange={e=>setActivationDate(e.target.value)}/></label><label>Fecha de cierre<input type="date" value={closureDate} onChange={e=>setClosureDate(e.target.value)}/></label></div>
    </div><div className="modal-footer sticky-footer"><button type="button" className="btn secondary" onClick={()=>setBoletaFormOpen(false)}>Cancelar</button><button className="btn primary" type="submit" disabled={saving}>{saving?'Guardando…':<><Check size={16}/>{boletaEditing?' Guardar cambios':' Guardar boleta'}</>}</button></div></form></div>}
    {mover&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setMover(null);}}><form className="modal student-modal" onSubmit={guardarTraslado}><div className="modal-head"><div><div className="eyebrow">MOVER DE SECCIÓN</div><h2>{mover.nombre_completo}</h2><p>Sección actual: <strong>{mover.seccion_nombre||'sin sección'}</strong>{mover.cedula?` · Cédula ${mover.cedula}`:''}</p></div><button type="button" className="icon-button" onClick={()=>setMover(null)}><X size={19}/></button></div>
      <div className="modal-body"><label>Sección nueva<select required value={destino} onChange={e=>setDestino(e.target.value)}><option value="">Selecciona la sección</option>{colegio.filter(c=>c.id!==mover.seccion_id).map(c=><option key={c.id} value={c.id}>{c.nombre}{c.nivel?` · ${c.nivel}`:''}</option>)}</select></label><label>Motivo (opcional)<input maxLength={300} value={motivo} onChange={e=>setMotivo(e.target.value)} placeholder="Ej.: cambio de horario, solicitud de la familia…"/></label><small className="field-hint">Sus boletas abiertas pasan a la sección nueva. Queda registrado que lo hiciste tú.</small></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={()=>setMover(null)}>Cancelar</button><button className="btn primary" type="submit" disabled={saving}>{saving?'Moviendo…':<><ArrowLeftRight size={16}/> Mover</>}</button></div></form></div>}

    {nuevoOpen&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setNuevoOpen(false);}}><form className="modal student-modal" onSubmit={guardarNuevo}><div className="modal-head"><div><div className="eyebrow">ESTUDIANTE NUEVO</div><h2>Agregar estudiante</h2><p>Antes de crearlo, búscalo en “Mover estudiantes”: si ya existe, trasládalo en lugar de crearlo otra vez.</p></div><button type="button" className="icon-button" onClick={()=>setNuevoOpen(false)}><X size={19}/></button></div>
      <div className="modal-body"><div className="student-form-grid"><label className="wide-field">Sección<select required value={nuevoForm.seccion_id} onChange={e=>setNuevoForm({...nuevoForm,seccion_id:e.target.value})}><option value="">Selecciona la sección</option>{colegio.map(c=><option key={c.id} value={c.id}>{c.nombre}{c.nivel?` · ${c.nivel}`:''}</option>)}</select></label>{CAMPOS_NUEVO.map(([campo,label,req])=><label key={campo} className={campo==='direccion'?'wide-field':''}>{label}{req?' *':''}<input required={req} type={campo.includes('correo')?'email':campo==='fecha_nacimiento'?'date':'text'} maxLength={campo==='direccion'?300:160} value={nuevoForm[campo]} onChange={e=>setNuevoForm({...nuevoForm,[campo]:e.target.value})}/></label>)}</div></div>
      <div className="modal-footer"><button type="button" className="btn secondary" onClick={()=>setNuevoOpen(false)}>Cancelar</button><button className="btn primary" type="submit" disabled={saving}>{saving?'Guardando…':<><UserPlus size={16}/> Agregar estudiante</>}</button></div></form></div>}
  </AppShell>;
}

function Stat({icon,tone,label,value,note,number}:{icon:ReactNode;tone:string;label:string;value:number;note:string;number:string}){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div><span>{label}</span><strong>{value}</strong><small>{note}</small></div><div className="stat-decoration">{number}</div></div>;}
function Heading({eyebrow,title,detail}:{eyebrow:string;title:string;detail:string}){return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{detail}</p></div></div>;}
function FormSection({n,title,detail}:{n:string;title:string;detail:string}){return <div className="form-section-title"><span>{n}</span><div><strong>{title}</strong><small>{detail}</small></div></div>;}
function RepeatHead({label,onDelete}:{label:string;onDelete:()=>void}){return <div className="repeat-card-title"><span>{label}</span><button type="button" className="icon-button danger-icon" onClick={onDelete}><Trash2 size={15}/></button></div>;}
function Empty({icon,title,detail,action}:{icon:ReactNode;title:string;detail:string;action?:ReactNode}){return <div className="empty-state"><div className="empty-icon">{icon}</div><strong>{title}</strong><span>{detail}</span>{action}</div>;}
function Tip({n,title,text}:{n:string;title:string;text:string}){return <div className="tip-row"><span className="tip-number">{n}</span><div><strong>{title}</strong><p>{text}</p></div></div>;}
function studentLabel(student: Pick<Student, 'first_name' | 'first_surname' | 'second_surname'>) { const surnames = [student.first_surname, student.second_surname].filter(Boolean).join(' '); return surnames ? `${surnames}, ${student.first_name}` : student.first_name; }
function StudentName({student}:{student:Student|Boleta}){return <div className="student-cell"><div className="initials">{student.first_name.slice(0,1)}{student.first_surname.slice(0,1)}</div><div><strong>{studentLabel(student)}</strong><small>N.º {student.student_number||'—'}</small></div></div>;}
function Toolbar({search,setSearch,sectionFilter,setSectionFilter,sections,placeholder,count}:{search:string;setSearch:(v:string)=>void;sectionFilter:string;setSectionFilter:(v:string)=>void;sections:Section[];placeholder:string;count:string}){return <div className="toolbar"><div className="search-field"><Search size={17}/><input placeholder={placeholder} value={search} onChange={e=>setSearch(e.target.value)}/></div><label className="filter-select"><Filter size={15}/><select value={sectionFilter} onChange={e=>setSectionFilter(e.target.value)}><option value="">Todas las secciones</option>{sections.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><span className="result-count">{count}</span></div>;}
function BoletaTable({rows,onEdit,onDelete,onDownload}:{rows:Boleta[];onEdit:(id:string)=>void;onDelete?:(row:Boleta)=>void;onDownload?:(id:string)=>void}){return <div className="table-wrap"><table><thead><tr><th>ESTUDIANTE</th><th>SECCIÓN</th><th>FECHA</th><th>ALERTAS</th><th>ESTADO</th><th/></tr></thead><tbody>{rows.map(b=><tr key={b.id}><td><StudentName student={b}/></td><td>{b.section_name}</td><td>{b.registration_date}</td><td><span className="alert-count"><AlertTriangle size={13}/> {b.alert_count}</span></td><td><span className={`status-pill ${statusClass(b.status)}`}>{b.status}</span></td><td><div className="row-actions">{onDownload&&<button className="icon-button" aria-label="Descargar boleta Excel" title="Descargar Excel" onClick={()=>onDownload(b.id)}><ArrowDownToLine size={15}/></button>}<button className="icon-button" aria-label="Editar boleta" onClick={()=>onEdit(b.id)}><Settings2 size={15}/></button>{onDelete&&<button className="icon-button danger-icon" aria-label="Eliminar boleta" onClick={()=>onDelete(b)}><Trash2 size={15}/></button>}</div></td></tr>)}</tbody></table></div>;}
function statusClass(status:string){if(status==='Activada')return'status-red';if(status==='En proceso')return'status-amber';if(status==='En espera')return'status-blue';if(status==='Cerrada')return'status-green';return'status-gray';}
