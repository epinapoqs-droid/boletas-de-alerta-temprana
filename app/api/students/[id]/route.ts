import { NextResponse } from 'next/server';
import { z } from 'zod';
import { errorJson, requireDocente } from '@/lib/session';
import { studentContactSchema } from '@/lib/student-fields';

// El docente corrige los datos de contacto de un estudiante de sus secciones.
// Los datos de identidad vienen del Registro y no se cambian aquí.
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = (await params).id;
  if (!z.uuid().safeParse(id).success) return NextResponse.json({ error: 'Estudiante no válido.' }, { status: 400 });
  const parsed = studentContactSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Revisa los datos.' }, { status: 400 });
  const s = await requireDocente();
  if (s.error) return s.error;
  const d = parsed.data;
  const { data, error } = await s.supabase.from('estudiantes').update({
    telefono: d.student_phone, correo: d.student_email, encargado_nombre: d.guardian_name,
    encargado_telefono: d.guardian_phone, encargado_correo: d.guardian_email, direccion: d.address, observaciones: d.notes,
  }).eq('id', id).select('id');
  if (error) return errorJson(error);
  if (!data?.length) return NextResponse.json({ error: 'No encontré ese estudiante en tus secciones.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
