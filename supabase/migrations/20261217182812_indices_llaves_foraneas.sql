-- Etapa 1 del plan de rendimiento (17/12/2026): índices para las 20 llaves foráneas que el asesor de
-- rendimiento de Supabase marcaba sin índice. Las columnas que usan las pantallas y los permisos ya
-- tenían índice; estas son de auditoría (creado_por, cambiado_por, confirmada_por, reabierta_por,
-- docente_id del historial) e institucion_id. Sirven al borrar o cambiar un docente o un colegio
-- (Postgres revisa estas llaves) y dejan limpio el asesor. No cambian datos ni permisos.
create index if not exists asignacion_estudiantes_institucion_id_idx on public.asignacion_estudiantes (institucion_id);
create index if not exists asignaciones_institucion_id_idx on public.asignaciones (institucion_id);
create index if not exists asistencia_ajustes_cambiado_por_idx on public.asistencia_ajustes (cambiado_por);
create index if not exists asistencia_ato_disparos_institucion_id_idx on public.asistencia_ato_disparos (institucion_id);
create index if not exists asistencia_avisos_institucion_id_idx on public.asistencia_avisos (institucion_id);
create index if not exists asistencia_excepciones_creado_por_idx on public.asistencia_excepciones (creado_por);
create index if not exists asistencia_excepciones_institucion_id_idx on public.asistencia_excepciones (institucion_id);
create index if not exists asistencia_historial_docente_id_idx on public.asistencia_historial (docente_id);
create index if not exists asistencia_historial_institucion_id_idx on public.asistencia_historial (institucion_id);
create index if not exists asistencia_justif_docente_institucion_id_idx on public.asistencia_justif_docente (institucion_id);
create index if not exists asistencia_lista_institucion_id_idx on public.asistencia_lista (institucion_id);
create index if not exists asistencia_sesiones_confirmada_por_idx on public.asistencia_sesiones (confirmada_por);
create index if not exists asistencia_sesiones_reabierta_por_idx on public.asistencia_sesiones (reabierta_por);
create index if not exists buzon_ajustes_cambiado_por_idx on public.buzon_ajustes (cambiado_por);
create index if not exists buzon_hilos_institucion_id_idx on public.buzon_hilos (institucion_id);
create index if not exists buzon_mensajes_institucion_id_idx on public.buzon_mensajes (institucion_id);
create index if not exists encargado_estudiante_creado_por_idx on public.encargado_estudiante (creado_por);
create index if not exists encargado_estudiante_institucion_id_idx on public.encargado_estudiante (institucion_id);
create index if not exists encargados_creado_por_idx on public.encargados (creado_por);
create index if not exists plan_estudios_institucion_id_idx on public.plan_estudios (institucion_id);
