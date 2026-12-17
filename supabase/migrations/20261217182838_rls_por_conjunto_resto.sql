-- Etapa 3 del plan de rendimiento (17/12/2026): el mismo patrón de 20261217165036_rls_por_conjunto
-- en las políticas de LECTURA que seguían llamando funciones con columnas de la fila (fila por fila):
-- incidencias, acciones y contactos de cada boleta, docente_seccion y las 7 tablas de asistencia.
-- Mismo alcance que antes (comprobado con huellas de lo que ve cada usuario, 0 diferencias).
-- Las políticas de crear/editar/borrar y las funciones puedo_ver_* no cambian (evalúan una sola fila).

-- Colegios donde el usuario es admin o auxiliar activo (= private.soy_admin_de o private.soy_auxiliar_de).
create or replace function private.colegios_que_supervisan() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select d.institucion_id from public.docentes d
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active' and (d.es_admin or d.es_auxiliar)
$$;

-- Secciones de las que el usuario es docente guía (= private.soy_guia_de).
create or replace function private.secciones_que_guio() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.secciones s join public.docentes d on d.id = s.docente_guia_id
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
  union
  select ds.seccion_id from public.docente_seccion ds join public.docentes d on d.id = ds.docente_id
  where ds.rol = 'guia' and d.auth_user_id = (select auth.uid()) and d.estado = 'active'
$$;

-- Estudiantes que el usuario puede ver (= private.puedo_ver_estudiante).
create or replace function private.mis_estudiantes() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.estudiantes e where e.institucion_id in (select private.colegios_que_administro())
  union
  select m.estudiante_id from public.matriculas m where m.vigente and m.seccion_id in (select private.mis_secciones())
$$;

-- Boletas que el usuario puede ver (= private.puedo_ver_boleta).
create or replace function private.mis_boletas() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select b.id from public.boletas b where b.seccion_id in (select private.mis_secciones())
$$;

-- Sesiones de asistencia que el usuario puede ver (= private.puedo_ver_sesion).
create or replace function private.mis_sesiones() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.asistencia_sesiones s
  where s.docente_id = (select private.mi_docente_id())
     or s.institucion_id in (select private.colegios_que_supervisan())
     or s.seccion_id in (select private.secciones_que_guio())
$$;

-- Asignaciones (materia en una sección) que el usuario puede ver (= private.puedo_ver_asignacion).
create or replace function private.mis_asignaciones_visibles() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select a.id from public.asignaciones a
  where a.docente_id = (select private.mi_docente_id())
     or a.institucion_id in (select private.colegios_que_supervisan())
     or a.seccion_id in (select private.secciones_que_guio())
$$;

revoke all on function private.colegios_que_supervisan(), private.secciones_que_guio(), private.mis_estudiantes(),
  private.mis_boletas(), private.mis_sesiones(), private.mis_asignaciones_visibles() from public, anon;
grant execute on function private.colegios_que_supervisan(), private.secciones_que_guio(), private.mis_estudiantes(),
  private.mis_boletas(), private.mis_sesiones(), private.mis_asignaciones_visibles() to authenticated;

-- Boletas: incidencias, acciones y contactos (ALL: solo cambia USING; WITH CHECK sigue con puedo_ver_boleta).
alter policy "incidencias de mis estudiantes" on public.incidencias
  using (estudiante_id in (select private.mis_estudiantes()));
alter policy "acciones por boleta" on public.plan_acciones
  using (boleta_id in (select private.mis_boletas()));
alter policy "contactos por boleta" on public.contactos_familia
  using (boleta_id in (select private.mis_boletas()));
alter policy "alertas por boleta" on public.boleta_alertas
  using (boleta_id in (select private.mis_boletas()));
alter policy "docente_seccion lectura" on public.docente_seccion
  using (docente_id = (select private.mi_docente_id()) or seccion_id in (select private.mis_secciones()));

-- Asistencia.
alter policy "sesiones visibles" on public.asistencia_sesiones
  using (id in (select private.mis_sesiones()));
alter policy "lista visible" on public.asistencia_lista
  using (sesion_id in (select private.mis_sesiones()));
alter policy "excepciones visibles" on public.asistencia_excepciones
  using (sesion_id in (select private.mis_sesiones()));
alter policy "historial visible" on public.asistencia_historial
  using (sesion_id in (select private.mis_sesiones()));
alter policy "disparos visibles" on public.asistencia_ato_disparos
  using (sesion_id in (select private.mis_sesiones()));
alter policy "asignaciones visibles" on public.asignaciones
  using (id in (select private.mis_asignaciones_visibles()));
alter policy "grupos visibles" on public.asignacion_estudiantes
  using (asignacion_id in (select private.mis_asignaciones_visibles()));
