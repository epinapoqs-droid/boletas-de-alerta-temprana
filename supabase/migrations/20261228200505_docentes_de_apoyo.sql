-- Docentes de apoyo: ven y descargan todo el colegio, sin cambiar nada (2026-12-28).
--
-- Decisión del usuario: atienden a los estudiantes con adecuaciones de todo el colegio. No dan clases, no pasan lista
-- y no modifican ningún dato. Entran a /apoyo.
--   - docentes.tipo_personal acepta 'apoyo'. No se combina con administrador, auxiliar ni con los permisos de crear o respaldar.
--   - Leen por funciones propias (apoyo_secciones, apoyo_estudiantes, exportar_asistencia). No entran en
--     private.mis_secciones(), porque esa función también abre la escritura.
--   - Un disparador en TODAS las tablas de public rechaza cualquier escritura de su cuenta, venga de donde venga.
--     Regla: toda tabla nueva de public lleva también este disparador (select private.proteger_de_apoyo()).
alter table public.docentes drop constraint docentes_tipo_personal_check;
alter table public.docentes add constraint docentes_tipo_personal_check check (tipo_personal in ('docente', 'administrativo', 'apoyo'));
alter table public.docentes add constraint docentes_apoyo_solo_lectura
  check (tipo_personal <> 'apoyo' or not (es_admin or es_auxiliar or puede_crear_estudiantes or puede_respaldar));

create or replace function private.soy_apoyo()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.docentes d
    where d.auth_user_id = (select auth.uid()) and d.estado = 'active' and d.tipo_personal = 'apoyo')
$$;

create or replace function private.apoyo_no_escribe()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.soy_apoyo() then
    raise exception 'Tu cuenta de docente de apoyo no tiene permiso para hacer cambios.' using errcode = '42501';
  end if;
  return null;
end $$;

create or replace function private.proteger_de_apoyo()
returns int language plpgsql set search_path = '' as $$
declare t record; n int := 0;
begin
  for t in select c.relname from pg_catalog.pg_class c join pg_catalog.pg_namespace s on s.oid = c.relnamespace
            where s.nspname = 'public' and c.relkind = 'r'
              and not exists (select 1 from pg_catalog.pg_trigger g where g.tgrelid = c.oid and g.tgname = 'apoyo_no_escribe') loop
    execute format('create trigger apoyo_no_escribe before insert or update or delete on public.%I for each statement execute function private.apoyo_no_escribe()', t.relname);
    n := n + 1;
  end loop;
  return n;
end $$;
select private.proteger_de_apoyo();

-- ============ Consultas de /apoyo ============

create or replace function private.apoyo_actual()
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid; v_admin boolean;
begin
  select x.institucion_id, x.es_admin into v_inst, v_admin from private.docente_actual() x;
  if not (v_admin or private.soy_auxiliar_de(v_inst) or private.soy_apoyo()) then
    raise exception 'Esta pantalla es para docentes de apoyo, auxiliares y administración.' using errcode = '42501';
  end if;
  return v_inst;
end $$;

create or replace function private.apoyo_secciones()
returns table (id uuid, nombre text, nivel text, guia text, estudiantes int)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid := private.apoyo_actual();
begin
  return query
    select s.id, s.nombre, coalesce(n.nombre, ''), coalesce(g.nombre_completo, ''),
           (select count(*)::int from public.matriculas m where m.seccion_id = s.id and m.vigente)
      from public.secciones s
      left join public.niveles n on n.id = s.nivel_id
      left join public.docentes g on g.id = s.docente_guia_id
     where s.institucion_id = v_inst and s.estado = 'active'
     order by coalesce(n.orden, 0), s.nombre;
end $$;

create or replace function private.apoyo_estudiantes(p_seccion uuid)
returns table (id_externo text, cedula text, nombre text)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid := private.apoyo_actual();
begin
  return query
    select e.id_externo, e.cedula, e.nombre_completo
      from public.matriculas m join public.estudiantes e on e.id = m.estudiante_id
     where m.seccion_id = p_seccion and m.vigente and m.institucion_id = v_inst
     order by e.apellido1, e.apellido2, e.nombre;
end $$;

-- Igual que antes, y además la usan los docentes de apoyo.
create or replace function private.exportar_asistencia(p_seccion uuid, p_todas boolean default false, p_periodo int default null,
                                                       p_desde date default null, p_hasta date default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean; r jsonb;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if coalesce(p_todas, false) and not (v_admin or private.soy_auxiliar_de(v_inst) or private.soy_apoyo()) then
    raise exception 'Solo el administrador, los auxiliares y los docentes de apoyo descargan la asistencia de todas las materias.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst) then
    raise exception 'No encontré esa sección.' using errcode = 'P0002';
  end if;

  with asig as (
    select a.id, coalesce(private.asignacion_principal(a.id), a.id) as grupo
      from public.asignaciones a
     where a.seccion_id = p_seccion and (coalesce(p_todas, false) or a.docente_id = v_doc)),
  ses as (
    select s.id, g.grupo, s.fecha, s.periodo, s.bloque_inicio, s.cantidad_lecciones, s.estado, s.creado_en, a.docente_id
      from asig g
      join public.asignaciones a on a.id = g.id
      join public.asistencia_sesiones s on s.asignacion_id = g.id
     where s.eliminado_en is null
       and (p_periodo is null or s.periodo = p_periodo)
       and (p_desde is null or s.fecha >= p_desde) and (p_hasta is null or s.fecha <= p_hasta)),
  cer as (select * from ses where estado = 'cerrada'),
  lis as (select c.grupo, c.id as sesion_id, l.estudiante_id from cer c join public.asistencia_lista l on l.sesion_id = c.id),
  est as (
    select x.grupo, e.id, e.id_externo, e.cedula, e.nombre, e.apellido1, e.apellido2,
           (row_number() over (partition by x.grupo order by e.apellido1, e.apellido2, e.nombre, e.id) - 1)::int as n
      from (select distinct grupo, estudiante_id from lis) x join public.estudiantes e on e.id = x.estudiante_id),
  mar as (
    select x.sesion_id, jsonb_agg(jsonb_build_array(e.n, x.numero_leccion, x.estado) order by e.n, x.numero_leccion) as v
      from cer c join public.asistencia_excepciones x on x.sesion_id = c.id
      join lis l on l.sesion_id = x.sesion_id and l.estudiante_id = x.estudiante_id
      join est e on e.grupo = c.grupo and e.id = x.estudiante_id
     group by x.sesion_id),
  fue as (
    select c.id as sesion_id, jsonb_agg(e.n order by e.n) as v
      from cer c join est e on e.grupo = c.grupo
      left join lis l on l.sesion_id = c.id and l.estudiante_id = e.id
     where l.estudiante_id is null group by c.id),
  jus as (
    select c.id as sesion_id, jsonb_agg(e.n order by e.n) as v
      from cer c join public.asistencia_justif_docente j on j.sesion_id = c.id and j.docente_id = c.docente_id
      join est e on e.grupo = c.grupo and e.id = j.estudiante_id
     group by c.id)
  select jsonb_build_object(
    'colegio', (select jsonb_build_object('nombre', i.nombre, 'codigo', i.codigo_mep) from public.instituciones i where i.id = v_inst),
    'anio', al.anio,
    'sin_confirmar', (select count(*) from ses where estado <> 'cerrada'),
    'grupos', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', a.id,
          'seccion', sec.nombre, 'nivel', n.nivel,
          'materia', m.nombre, 'docente', coalesce(d.nombre_completo, ''),
          -- Lecciones de apoyo que da otro docente: la nota de la web las suma y este grupo no las lleva.
          'apoyo_aparte', exists (
            select 1 from public.asistencia_sesiones o join public.materias mo on mo.id = o.materia_id
             where o.seccion_id = sec.id and mo.materia_principal_id = a.materia_id and o.estado = 'cerrada' and o.eliminado_en is null
               and o.asignacion_id not in (select z.id from asig z where z.grupo = a.id)),
          'estudiantes', (select jsonb_agg(jsonb_build_object('id', e.id_externo, 'cedula', e.cedula, 'nombre', e.nombre,
                                 'apellido1', e.apellido1, 'apellido2', e.apellido2) order by e.n) from est e where e.grupo = a.id),
          'sesiones', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('fecha', c.fecha, 'periodo', c.periodo, 'lecciones', c.cantidad_lecciones,
                                 'marcas', mar.v, 'fuera', fue.v, 'justificadas', jus.v)) order by c.fecha, coalesce(c.bloque_inicio, 0), c.creado_en)
                         from cer c left join mar on mar.sesion_id = c.id left join fue on fue.sesion_id = c.id left join jus on jus.sesion_id = c.id
                        where c.grupo = a.id))
        order by m.nombre, d.nombre_completo, a.id)
      from public.asignaciones a
      join public.materias m on m.id = a.materia_id
      left join public.docentes d on d.id = a.docente_id
     where a.id in (select grupo from cer)), '[]'::jsonb))
    into r
    from public.secciones sec
    join public.anios_lectivos al on al.id = sec.anio_lectivo_id
    join public.niveles n on n.id = sec.nivel_id
   where sec.id = p_seccion;
  return r;
end $$;

-- Igual que antes, pero no deja asignar secciones ni materias a un docente de apoyo.
create or replace function private.soporte_validar(p_inst uuid, p_docente uuid, p_seccion uuid, p_materia uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform 1 from public.docentes d where d.id = p_docente and d.institucion_id = p_inst and d.estado = 'active';
  if not found then raise exception 'No encontré a esa persona activa en tu colegio.' using errcode = 'P0002'; end if;
  if exists (select 1 from public.docentes d where d.id = p_docente and d.tipo_personal = 'apoyo') then
    raise exception 'Es docente de apoyo: ya ve todas las secciones y no lleva materias.' using errcode = 'P0001';
  end if;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = p_inst and s.estado = 'active';
  if not found then raise exception 'No encontré esa sección activa en tu colegio.' using errcode = 'P0002'; end if;
  if p_materia is not null then
    perform 1 from public.materias m where m.id = p_materia and m.institucion_id = p_inst and m.activo;
    if not found then raise exception 'No encontré esa materia activa en tu colegio.' using errcode = 'P0002'; end if;
  end if;
end $$;

create or replace function public.apoyo_secciones() returns table (id uuid, nombre text, nivel text, guia text, estudiantes int)
  language sql stable security invoker set search_path = '' as $$ select * from private.apoyo_secciones() $$;
create or replace function public.apoyo_estudiantes(p_seccion uuid) returns table (id_externo text, cedula text, nombre text)
  language sql stable security invoker set search_path = '' as $$ select * from private.apoyo_estudiantes(p_seccion) $$;

revoke all on function private.soy_apoyo(), private.apoyo_no_escribe(), private.proteger_de_apoyo(), private.apoyo_actual(),
  private.apoyo_secciones(), private.apoyo_estudiantes(uuid), public.apoyo_secciones(), public.apoyo_estudiantes(uuid) from public, anon, authenticated;
grant execute on function private.apoyo_secciones(), private.apoyo_estudiantes(uuid),
  public.apoyo_secciones(), public.apoyo_estudiantes(uuid) to authenticated;
