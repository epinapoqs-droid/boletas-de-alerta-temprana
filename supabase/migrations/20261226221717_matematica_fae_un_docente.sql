-- Matemática y fortalecimiento (FAE): se dividen solo cuando las dan dos docentes distintos (2026-12-26).
--
-- Decisión del usuario: de 7.º a 9.º una sección tiene 5 lecciones de Matemática y 1 de fortalecimiento.
--   - El MISMO docente da las dos  → una sola materia: Matemática, 6 lecciones. No se habla de fortalecimiento.
--   - DOS docentes distintos       → Matemática (5) y fortalecimiento (1) por aparte, como hasta ahora.
-- Se decide al consultar, según las asignaciones activas: no se guarda ni se convierte nada. Si soporte pasa
-- el fortalecimiento a otro docente, la división aparece sola, y al revés.
-- El resumen, la racha de 3 ausencias y la boleta ATO ya sumaban las dos materias: no cambian.
-- No toca tablas ni datos. Vale para cualquier materia de apoyo (materias.materia_principal_id).

-- Asignación de la materia principal cuando UN solo docente da la principal y su apoyo en la sección; si no, null.
create or replace function private.asignacion_principal(p_asignacion uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select p.id
    from public.asignaciones a
    join public.materias m on m.id = a.materia_id
    join public.asignaciones p on p.seccion_id = a.seccion_id and p.docente_id = a.docente_id and p.activa
                              and p.materia_id = coalesce(m.materia_principal_id, m.id)
   where a.id = p_asignacion and a.activa
     and exists (select 1 from public.asignaciones ap join public.materias mp on mp.id = ap.materia_id
                  where ap.seccion_id = a.seccion_id and ap.docente_id = a.docente_id and ap.activa
                    and mp.materia_principal_id = p.materia_id)
     and not exists (select 1 from public.asignaciones o join public.materias mo on mo.id = o.materia_id
                       join public.docentes d on d.id = o.docente_id and d.estado = 'active'
                      where o.seccion_id = a.seccion_id and o.docente_id <> a.docente_id and o.activa
                        and coalesce(mo.materia_principal_id, mo.id) = p.materia_id)
$$;

-- La asignación y, si es la principal de una materia unificada, también las de apoyo del mismo docente.
create or replace function private.asignaciones_unidas(p_asignacion uuid)
returns setof uuid language sql stable security definer set search_path = '' as $$
  select p_asignacion
  union
  select ap.id
    from public.asignaciones a
    join public.asignaciones ap on ap.seccion_id = a.seccion_id and ap.docente_id = a.docente_id and ap.activa
    join public.materias mp on mp.id = ap.materia_id and mp.materia_principal_id = a.materia_id
   where a.id = p_asignacion and private.asignacion_principal(a.id) = a.id
$$;

-- Cambia la forma del resultado (columna nueva «unificada»): hay que quitarlas y crearlas de nuevo.
drop function public.soporte_asistencia_seccion(uuid);
drop function private.soporte_asistencia_seccion(uuid);
drop function public.mis_asignaciones(boolean);
drop function private.mis_asignaciones(boolean);

-- Las materias del docente; con p_todas = true, todas las del colegio (solo admin y auxiliares).
create or replace function private.mis_asignaciones(p_todas boolean default false)
returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
               lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
               apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean, unificada boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if coalesce(p_todas, false) and not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'Solo el administrador y los auxiliares ven la asistencia de todo el colegio.' using errcode = '42501';
  end if;
  return query
    select a.id, s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0), m.id, m.codigo, m.nombre,
           -- unificada: 5 de Matemática + 1 de fortalecimiento = 6
           case when u.principal is null then pe.lecciones_semana
                else pe.lecciones_semana + coalesce((
                  select sum(pa.lecciones_semana)::int
                    from public.asignaciones ax
                    join public.materias mx on mx.id = ax.materia_id and mx.materia_principal_id = m.id
                    join public.plan_estudios pa on pa.materia_id = mx.id and pa.nivel_id = s.nivel_id
                   where ax.seccion_id = s.id and ax.docente_id = a.docente_id and ax.activa), 0) end,
           a.grupo_dividido,
           (select count(*)::int from public.asignacion_estudiantes ae where ae.asignacion_id = a.id),
           (select count(*)::int from public.matriculas mt where mt.seccion_id = s.id and mt.vigente),
           (select count(*)::int from public.asistencia_sesiones x where x.asignacion_id in (select private.asignaciones_unidas(a.id)) and x.eliminado_en is null),
           (select count(*)::int from public.asistencia_sesiones x where x.asignacion_id in (select private.asignaciones_unidas(a.id)) and x.eliminado_en is null and x.estado <> 'cerrada'),
           (select max(x.fecha) from public.asistencia_sesiones x where x.asignacion_id in (select private.asignaciones_unidas(a.id)) and x.eliminado_en is null),
           -- materias de apoyo de esta materia que da OTRO docente en la sección (si las da el mismo, no se mencionan)
           case when u.principal is not null then '' else
             coalesce((select string_agg(ap.nombre || coalesce(' ' || pa.lecciones_semana || '/sem', '') || ' · ' || quien.nombres, '; ' order by ap.nombre)
                         from public.materias ap
                         join lateral (select string_agg(d.nombre_completo, ', ' order by d.nombre_completo) as nombres
                                         from public.asignaciones a2 join public.docentes d on d.id = a2.docente_id
                                        where a2.seccion_id = s.id and a2.materia_id = ap.id and a2.activa) quien on quien.nombres is not null
                         left join public.plan_estudios pa on pa.materia_id = ap.id and pa.nivel_id = s.nivel_id
                        where ap.materia_principal_id = m.id), '') end,
           m.materia_principal_id is not null,
           private.periodo_del_colegio(a.institucion_id),
           coalesce(dd.nombre_completo, ''),
           a.docente_id = v_doc,
           u.principal is not null
      from public.asignaciones a
      left join public.docentes dd on dd.id = a.docente_id
      join public.secciones s on s.id = a.seccion_id
      join public.materias m on m.id = a.materia_id
      left join public.niveles n on n.id = s.nivel_id
      left join public.plan_estudios pe on pe.nivel_id = s.nivel_id and pe.materia_id = m.id
     cross join lateral (select private.asignacion_principal(a.id) as principal) u
     where a.institucion_id = v_inst and a.activa and s.estado = 'active'
       and (a.docente_id = v_doc or coalesce(p_todas, false))
       and (u.principal is null or u.principal = a.id)   -- la de fortalecimiento queda dentro de Matemática
     order by coalesce(n.orden, 0), s.nombre, m.nombre, dd.nombre_completo;
end $$;

-- Igual que mis_asignaciones, para una sección (panel de soporte).
create or replace function private.soporte_asistencia_seccion(p_seccion uuid)
returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
               lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
               apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean, unificada boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst;
  if not found then raise exception 'No encontré esa sección en tu colegio.' using errcode = 'P0002'; end if;
  -- mis_asignaciones(true) ya es la vista de todo el colegio para admin y auxiliares.
  return query select ma.* from private.mis_asignaciones(true) ma where ma.seccion_id = p_seccion;
end $$;

create or replace function private.abrir_sesion(p_asignacion uuid, p_fecha date, p_bloque int, p_cantidad int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; a record; v_id uuid; n int; v_principal uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select * into a from public.asignaciones where id = p_asignacion and docente_id = v_doc and activa;
  if a.id is null then raise exception 'No encontré esa materia entre las tuyas.' using errcode = 'P0002'; end if;
  -- Un solo docente con Matemática y fortalecimiento: toda sesión nueva es de Matemática.
  v_principal := private.asignacion_principal(a.id);
  if v_principal is not null and v_principal <> a.id then
    select * into a from public.asignaciones where id = v_principal;
  end if;
  if p_fecha is null or p_fecha > private.hoy_cr() then
    raise exception 'La fecha no puede ser futura.' using errcode = 'P0001';
  end if;
  if p_cantidad is null or p_cantidad not between 1 and 12 then
    raise exception 'La cantidad de lecciones debe estar entre 1 y 12.' using errcode = 'P0001';
  end if;
  if p_bloque is not null and (p_bloque not between 1 and 16 or not exists (
       select 1 from public.bloques_horario b where b.institucion_id = v_inst and b.numero = p_bloque)) then
    raise exception 'Ese bloque no existe en el horario del colegio.' using errcode = 'P0001';
  end if;
  if v_principal is not null and exists (
       select 1 from public.asistencia_sesiones x
        where x.asignacion_id in (select private.asignaciones_unidas(a.id)) and x.fecha = p_fecha
          and x.bloque_inicio is not distinct from p_bloque and x.eliminado_en is null) then
    raise exception 'Ya tienes una sesión de esa materia ese día y en ese bloque.' using errcode = 'P0001';
  end if;
  begin
    insert into public.asistencia_sesiones (institucion_id, asignacion_id, seccion_id, materia_id, docente_id, fecha, bloque_inicio, cantidad_lecciones, periodo)
    values (v_inst, a.id, a.seccion_id, a.materia_id, v_doc, p_fecha, p_bloque, p_cantidad, private.periodo_del_colegio(v_inst))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Ya tienes una sesión de esa materia ese día y en ese bloque.' using errcode = 'P0001';
  end;
  insert into public.asistencia_lista (institucion_id, sesion_id, estudiante_id)
  select v_inst, v_id, m.estudiante_id
    from public.matriculas m
    join public.estudiantes e on e.id = m.estudiante_id and e.estado = 'active'
   where m.seccion_id = a.seccion_id and m.vigente
     and (not a.grupo_dividido or exists (select 1 from public.asignacion_estudiantes ae where ae.asignacion_id = a.id and ae.estudiante_id = m.estudiante_id))
  on conflict do nothing;
  get diagnostics n = row_count;
  if n = 0 then
    raise exception 'La sección no tiene estudiantes matriculados para pasar lista.' using errcode = 'P0001';
  end if;
  return v_id;
end $$;

-- Sesiones de una materia; unificada: incluye las de fortalecimiento del mismo docente.
create or replace function private.sesiones_de(p_asignacion uuid)
returns table (id uuid, fecha date, bloque_inicio int, cantidad_lecciones int, estado text, estudiantes int, ausentes int, tardias int, periodo int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.docente_actual();
  if not private.puedo_ver_asignacion(p_asignacion) then raise exception 'No encontré esa materia.' using errcode = 'P0002'; end if;
  return query
    select s.id, s.fecha, s.bloque_inicio, s.cantidad_lecciones, s.estado,
           (select count(*)::int from public.asistencia_lista l where l.sesion_id = s.id),
           (select count(distinct x.estudiante_id)::int from public.asistencia_excepciones x where x.sesion_id = s.id and x.estado in ('AI', 'E')),
           (select count(distinct x.estudiante_id)::int from public.asistencia_excepciones x where x.sesion_id = s.id and x.estado = 'T'),
           s.periodo
      from public.asistencia_sesiones s
     where s.asignacion_id in (select private.asignaciones_unidas(p_asignacion)) and s.eliminado_en is null
     order by s.fecha desc, coalesce(s.bloque_inicio, 0) desc, s.creado_en desc
     limit 400;
end $$;

-- ============ Soporte ============

create or replace function private.soporte_docentes()
returns table (id uuid, nombre text, correo text, es_admin boolean, es_auxiliar boolean, tipo_personal text,
               secciones int, materias int, guia_de text)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  return query
    select d.id, d.nombre_completo, d.correo, d.es_admin, d.es_auxiliar, d.tipo_personal,
           (select count(*)::int from (
              select ds.seccion_id from public.docente_seccion ds where ds.docente_id = d.id
              union select s.id from public.secciones s where s.docente_guia_id = d.id) x),
           (select count(*)::int from public.asignaciones a where a.docente_id = d.id and a.activa
              and coalesce(private.asignacion_principal(a.id), a.id) = a.id),
           coalesce((select string_agg(s.nombre, ', ' order by s.nombre) from public.secciones s
                      where s.docente_guia_id = d.id and s.estado = 'active'), '')
      from public.docentes d
     where d.institucion_id = v_inst and d.estado = 'active'
     order by d.nombre_completo;
end $$;

create or replace function private.soporte_asignaciones_docente(p_docente uuid)
returns table (seccion_id uuid, seccion text, nivel text, nivel_orden int, es_guia boolean, rol text, materias jsonb)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  perform 1 from public.docentes d where d.id = p_docente and d.institucion_id = v_inst;
  if not found then raise exception 'No encontré a esa persona en tu colegio.' using errcode = 'P0002'; end if;
  return query
    with secs as (
      select ds.seccion_id, ds.rol from public.docente_seccion ds where ds.docente_id = p_docente
      union
      select s.id, 'guia' from public.secciones s where s.docente_guia_id = p_docente
      union
      select a.seccion_id, 'docente' from public.asignaciones a where a.docente_id = p_docente and a.activa
    ), una as (
      select x.seccion_id, case when bool_or(x.rol = 'guia') then 'guia' else min(x.rol) end as rol from secs x group by x.seccion_id
    )
    select s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0),
           (s.docente_guia_id = p_docente or u.rol = 'guia' or exists (
              select 1 from public.docente_seccion ds where ds.seccion_id = s.id and ds.docente_id = p_docente and ds.rol = 'guia')),
           u.rol,
           coalesce((select jsonb_agg(jsonb_build_object(
                       'asignacion_id', a.id, 'materia_id', m.id, 'codigo', m.codigo, 'nombre', m.nombre,
                       'unificada_con', nullif(private.asignacion_principal(a.id), a.id),   -- solo en la de fortalecimiento
                       'sesiones', (select count(*) from public.asistencia_sesiones x where x.asignacion_id = a.id and x.eliminado_en is null))
                     order by m.nombre)
                       from public.asignaciones a join public.materias m on m.id = a.materia_id
                      where a.docente_id = p_docente and a.seccion_id = s.id and a.activa), '[]'::jsonb)
      from una u
      join public.secciones s on s.id = u.seccion_id and s.institucion_id = v_inst and s.estado = 'active'
      left join public.niveles n on n.id = s.nivel_id
     order by coalesce(n.orden, 0), s.nombre;
end $$;

-- ============ Envoltorios públicos y permisos ============

create or replace function public.mis_asignaciones(p_todas boolean default false)
  returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
                 lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
                 apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean, unificada boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.mis_asignaciones(p_todas) $$;
create or replace function public.soporte_asistencia_seccion(p_seccion uuid)
  returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
                 lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
                 apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean, unificada boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_asistencia_seccion(p_seccion) $$;

revoke all on function private.asignacion_principal(uuid), private.asignaciones_unidas(uuid),
  private.mis_asignaciones(boolean), private.soporte_asistencia_seccion(uuid),
  public.mis_asignaciones(boolean), public.soporte_asistencia_seccion(uuid) from public, anon;
grant execute on function private.mis_asignaciones(boolean), private.soporte_asistencia_seccion(uuid),
  public.mis_asignaciones(boolean), public.soporte_asistencia_seccion(uuid) to authenticated;
