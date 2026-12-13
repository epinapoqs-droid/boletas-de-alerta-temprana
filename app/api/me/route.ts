import { NextResponse } from 'next/server';
import { requireDocente } from '@/lib/session';

export async function GET() {
  const s = await requireDocente();
  if (s.error) return s.error;
  const d = s.docente;
  return NextResponse.json({ nombre: d.nombre_completo, correo: d.correo, es_admin: d.es_admin, puede_crear_estudiantes: d.es_admin || d.puede_crear_estudiantes, colegio: d.instituciones?.nombre ?? '' });
}
