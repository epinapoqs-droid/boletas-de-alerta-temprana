'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, BookOpen, ClipboardCheck, FileDown, Users } from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { fechaLarga, type Asignacion } from '@/lib/asistencia';

type Seccion = { id: string; nombre: string; nivel: string; estudiantes: number; mia: boolean; soy_guia: boolean };
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Mis secciones: solo las que el docente tiene asignadas (también si es administrador), con sus materias,
// el acceso a pasar lista y el respaldo de la asistencia en Excel, por sección o de todas juntas.
export default function MisSecciones({ secciones, cargando, esSoporte, avisar, fallar }: { secciones: Seccion[]; cargando: boolean; esSoporte: boolean; avisar: (m: string) => void; fallar: (m: string) => void }) {
  const [materias, setMaterias] = useState<Asignacion[] | null>(null);
  const [error, setError] = useState('');
  const [bajando, setBajando] = useState('');
  useEffect(() => {
    let vivo = true;
    void createClient().rpc('mis_asignaciones', { p_todas: false }).then(({ data, error: e }) => {
      if (!vivo) return;
      if (e) setError('No se pudieron cargar tus materias. Recarga la página.');
      setMaterias(((data ?? []) as Asignacion[]).filter(a => a.mia));
    });
    return () => { vivo = false; };
  }, []);

  async function bajar(seccion?: Seccion) {
    setBajando(seccion?.id ?? 'todas');
    try {
      const r = await fetch(`/api/asistencia/excel${seccion ? `?seccion=${seccion.id}` : ''}`, { cache: 'no-store' });
      if (r.status === 401) { window.location.href = '/login'; return; }
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error || 'No se pudo preparar el respaldo.');
      const url = URL.createObjectURL(await r.blob()); const a = document.createElement('a');
      a.href = url; a.download = /filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') ?? '')?.[1] ?? 'asistencia.xlsx';
      a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
      avisar(`Respaldo de ${seccion ? seccion.nombre : 'todas tus secciones'} descargado.`);
    } catch (e) { fallar(e instanceof Error ? e.message : 'No se pudo preparar el respaldo.'); }
    finally { setBajando(''); }
  }

  // Asignadas como sección o por una materia activa.
  const mias = secciones.filter(s => s.mia || materias?.some(m => m.seccion_id === s.id));
  const listas = (materias ?? []).reduce((n, m) => n + m.sesiones, 0);
  const espera = cargando || !materias;

  return <>
    <div className="page-heading"><div><h1>Mis secciones</h1><p>{espera ? 'Cargando…' : mias.length ? `Tienes ${plural(mias.length, 'sección asignada', 'secciones asignadas')}. Desde aquí pasas lista y descargas el respaldo de la asistencia.` : 'Aquí salen las secciones que tienes asignadas.'}</p></div>
      {mias.length > 1 && listas > 0 && <button className="btn primary" disabled={!!bajando} onClick={() => void bajar()}><FileDown size={17}/> {bajando === 'todas' ? 'Preparando…' : 'Respaldo de todas (Excel)'}</button>}</div>
    {error && <div className="asis-nota"><AlertTriangle size={15}/> {error}</div>}
    {!espera && !mias.length && <div className="panel"><div className="empty-state"><div className="empty-icon"><BookOpen size={22}/></div><strong>Todavía no tienes secciones</strong><span>{esSoporte ? 'Asígnatelas en el Panel de soporte.' : 'Pide a soporte (administración o auxiliares) que te asigne tus secciones y materias.'}</span></div></div>}
    {!espera && <div className="ms-lista">{mias.map(s => {
      const suyas = materias.filter(m => m.seccion_id === s.id); const n = suyas.reduce((t, m) => t + m.sesiones, 0); const abiertas = suyas.reduce((t, m) => t + m.abiertas, 0);
      const ultima = suyas.map(m => m.ultima ?? '').sort().pop();
      return <section className="panel ms-tarjeta" key={s.id} aria-label={`Sección ${s.nombre}`}>
        <div className="ms-cabeza"><h2>{s.nombre}</h2>{s.soy_guia && <span className="chip-admin">guía</span>}<span className="ms-est"><Users size={16} aria-hidden="true"/> {plural(s.estudiantes, 'estudiante', 'estudiantes')}</span></div>
        {suyas.length ? <ul>{suyas.map(m => <li key={m.id}><strong>{m.materia}</strong>{m.lecciones_semana ? ` · ${plural(m.lecciones_semana, 'lección', 'lecciones')} por semana` : ''}</li>)}</ul> : <p>{error ? '—' : 'Sin materia asignada. Pídela a soporte para pasar lista.'}</p>}
        <p>{n ? `${plural(n, 'lista', 'listas')} · última: ${ultima ? fechaLarga(ultima) : '—'}` : 'Todavía no hay listas.'}{abiertas > 0 && <span className="reg-pend">{abiertas} sin confirmar</span>}</p>
        <div className="ms-botones">
          {suyas.length > 0 && <Link className="btn primary" href={`/asistencia?seccion=${s.id}`}><ClipboardCheck size={16}/> Pasar lista</Link>}
          {n > 0 && <button className="btn secondary" disabled={!!bajando} title="Descargar la asistencia en Excel" onClick={() => void bajar(s)}><FileDown size={16}/> {bajando === s.id ? 'Preparando…' : 'Respaldo'}</button>}</div>
      </section>; })}</div>}
  </>;
}
