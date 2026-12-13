-- Traslados de estudiantes entre secciones y permiso para crear estudiantes (2026-12-13).
--
-- Decisiones del usuario:
--   - Cualquier docente activo del colegio puede mover a un estudiante que ya existe a otra sección.
--     Un solo docente lo hace y queda actualizado para todos (es la misma base).
--   - Crear estudiantes nuevos: solo el administrador y los docentes a los que él les marque
--     docentes.puede_crear_estudiantes en el panel.
--   - Las boletas abiertas (Activada, En proceso, En espera) se van con el estudiante a la sección nueva;
--     las Cerradas y Eliminadas se quedan donde estaban.
--
-- Diseño:
--   - La lógica que salta RLS vive en el esquema private (security definer, no expuesto por la API).
--   - Las funciones públicas son security invoker y solo llaman a las privadas.
--   - El docente que no es guía de un estudiante NO ve sus datos de contacto ni sus boletas:
--     la búsqueda devuelve solo nombre, cédula, código y sección.
--   - El traslado cierra la matrícula vigente (vigente = false, fecha_fin, estado 'trasladado')
--     y abre otra: queda el historial y quién lo hizo (registrado_por).

alter table public.docentes
  add column if not exists puede_crear_estudiantes boolean not null default false;

alter table public.matriculas
  add column if not exists registrado_por uuid references public.docentes(id) on delete set null,
  add column if not exists motivo text not null default '' check (char_length(motivo) <= 300);
create index if not exists matriculas_registrado_por_idx on public.matriculas (registrado_por);

-- Un estudiante tiene como máximo una matrícula vigente por año lectivo.
create unique index if not exists matriculas_una_vigente_por_anio
  on public.matriculas (estudiante_id, anio_lectivo_id) where vigente;

-- ============ Lógica privada (security definer) ============

-- Docente activo que llama (id e institución), o error 42501.
create or replace function private.docente_actual(out docente_id uuid, out institucion_id uuid, out es_admin boolean, out puede_crear boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  select d.id, d.institucion_id, d.es_admin, d.puede_crear_estudiantes
    into docente_id, institucion_id, es_admin, puede_crear
    from public.docentes d
   where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
   limit 1;
  if docente_id is null then
    raise exception 'Tu correo no está registrado como docente activo.' using errcode = '42501';
  end if;
end $$;

create or replace function private.secciones_del_colegio()
returns table (id uuid, nombre text, nivel text, nivel_orden int, anio int)
language sql stable security definer set search_path = '' as $$
  select s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0), a.anio
    from public.secciones s
    left join public.niveles n on n.id = s.nivel_id
    left join public.anios_lectivos a on a.id = s.anio_lectivo_id
   where s.institucion_id = (select x.institucion_id from private.docente_actual() x)
     and s.estado = 'active'
   order by coalesce(n.orden, 0), s.nombre
$$;

create or replace function private.buscar_estudiantes(p_texto text)
returns table (id uuid, id_externo text, cedula text, nombre_completo text, seccion_id uuid, seccion_nombre text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inst uuid;
  v_t text := lower(trim(coalesce(p_texto, '')));
begin
  select x.institucion_id into v_inst from private.docente_actual() x;
  if char_length(v_t) < 2 then return; end if;
  return query
    select e.id, e.id_externo, e.cedula,
           coalesce(nullif(e.nombre_completo, ''), trim(e.nombre || ' ' || e.apellido1 || ' ' || e.apellido2)),
           s.id, s.nombre
      from public.estudiantes e
      left join public.matriculas m on m.estudiante_id = e.id and m.vigente
      left join public.secciones s on s.id = m.seccion_id
     where e.institucion_id = v_inst
       and e.estado = 'active'
       and (lower(e.nombre || ' ' || e.apellido1 || ' ' || e.apellido2) like '%' || v_t || '%'
            or lower(e.apellido1 || ' ' || e.apellido2 || ' ' || e.nombre) like '%' || v_t || '%'
            or lower(e.cedula) like v_t || '%'
            or lower(e.id_externo) like v_t || '%')
     order by e.apellido1, e.apellido2, e.nombre
     limit 30;
end $$;

create or replace function private.trasladar_estudiante(p_estudiante uuid, p_seccion uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid;
  v_dest public.secciones%rowtype;
  v_actual public.matriculas%rowtype;
  v_nueva uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;

  perform 1 from public.estudiantes e where e.id = p_estudiante and e.institucion_id = v_inst and e.estado = 'active';
  if not found then raise exception 'No encontré ese estudiante en tu colegio.' using errcode = 'P0002'; end if;

  select * into v_dest from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst and s.estado = 'active';
  if v_dest.id is null then raise exception 'No encontré esa sección en tu colegio.' using errcode = 'P0002'; end if;

  -- Bloquea la matrícula vigente para que dos docentes no lo muevan a la vez.
  select * into v_actual from public.matriculas m
   where m.estudiante_id = p_estudiante and m.vigente and m.anio_lectivo_id = v_dest.anio_lectivo_id
   for update;
  if v_actual.seccion_id = p_seccion then
    raise exception 'El estudiante ya está en esa sección.' using errcode = 'P0001';
  end if;

  if v_actual.id is not null then
    update public.matriculas
       set vigente = false, fecha_fin = current_date, estado = 'trasladado'
     where id = v_actual.id;
  end if;

  insert into public.matriculas (institucion_id, id_externo, estudiante_id, anio_lectivo_id, nivel_id, seccion_id,
                                 fecha_inicio, vigente, estado, registrado_por, motivo)
  values (v_inst, 'MAT-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), p_estudiante,
          v_dest.anio_lectivo_id, v_dest.nivel_id, p_seccion, current_date, true, 'active', v_doc,
          left(coalesce(trim(p_motivo), ''), 300))
  returning id into v_nueva;

  -- Las boletas abiertas siguen al estudiante; las cerradas o eliminadas quedan como historial.
  update public.boletas
     set seccion_id = p_seccion
   where estudiante_id = p_estudiante and institucion_id = v_inst
     and estado in ('Activada', 'En proceso', 'En espera');

  return v_nueva;
end $$;

create or replace function private.crear_estudiante(p jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_admin boolean; v_puede boolean;
  v_dest public.secciones%rowtype;
  v_id uuid;
  v_nombre text := trim(coalesce(p->>'nombre', ''));
  v_ap1 text := trim(coalesce(p->>'apellido1', ''));
  v_ap2 text := trim(coalesce(p->>'apellido2', ''));
  v_ced text := trim(coalesce(p->>'cedula', ''));
begin
  select x.docente_id, x.institucion_id, x.es_admin, x.puede_crear into v_doc, v_inst, v_admin, v_puede from private.docente_actual() x;
  if not (v_admin or v_puede) then
    raise exception 'No tienes permiso para crear estudiantes. Pídeselo al administrador.' using errcode = '42501';
  end if;
  if v_nombre = '' or v_ap1 = '' then
    raise exception 'Escribe el nombre y el primer apellido.' using errcode = 'P0001';
  end if;

  select * into v_dest from public.secciones s where s.id = (p->>'seccion_id')::uuid and s.institucion_id = v_inst and s.estado = 'active';
  if v_dest.id is null then raise exception 'Elige una sección de tu colegio.' using errcode = 'P0001'; end if;

  if v_ced <> '' and exists (select 1 from public.estudiantes e where e.institucion_id = v_inst and e.cedula = v_ced) then
    raise exception 'Ya existe un estudiante con esa cédula. Búscalo y trasládalo en lugar de crearlo.' using errcode = 'P0001';
  end if;

  insert into public.estudiantes (institucion_id, id_externo, cedula, nombre, apellido1, apellido2, nombre_completo,
                                  fecha_nacimiento, telefono, correo, direccion,
                                  encargado_nombre, encargado_telefono, encargado_correo)
  values (v_inst, 'EST-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), v_ced,
          v_nombre, v_ap1, v_ap2, trim(v_nombre || ' ' || v_ap1 || ' ' || v_ap2),
          nullif(p->>'fecha_nacimiento', '')::date,
          left(coalesce(p->>'telefono', ''), 40), left(coalesce(p->>'correo', ''), 160), left(coalesce(p->>'direccion', ''), 300),
          left(coalesce(p->>'encargado_nombre', ''), 160), left(coalesce(p->>'encargado_telefono', ''), 40), left(coalesce(p->>'encargado_correo', ''), 160))
  returning id into v_id;

  insert into public.matriculas (institucion_id, id_externo, estudiante_id, anio_lectivo_id, nivel_id, seccion_id,
                                 fecha_inicio, vigente, estado, registrado_por, motivo)
  values (v_inst, 'MAT-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)), v_id,
          v_dest.anio_lectivo_id, v_dest.nivel_id, v_dest.id, current_date, true, 'active', v_doc, 'Estudiante nuevo');

  return v_id;
end $$;

revoke all on function private.docente_actual(), private.secciones_del_colegio(), private.buscar_estudiantes(text),
  private.trasladar_estudiante(uuid, uuid, text), private.crear_estudiante(jsonb) from public, anon;
grant execute on function private.docente_actual(), private.secciones_del_colegio(), private.buscar_estudiantes(text),
  private.trasladar_estudiante(uuid, uuid, text), private.crear_estudiante(jsonb) to authenticated;

-- ============ Funciones públicas (llamables con rpc; security invoker) ============

create or replace function public.secciones_del_colegio()
returns table (id uuid, nombre text, nivel text, nivel_orden int, anio int)
language sql stable security invoker set search_path = '' as $$ select * from private.secciones_del_colegio() $$;

create or replace function public.buscar_estudiantes(p_texto text)
returns table (id uuid, id_externo text, cedula text, nombre_completo text, seccion_id uuid, seccion_nombre text)
language sql stable security invoker set search_path = '' as $$ select * from private.buscar_estudiantes(p_texto) $$;

create or replace function public.trasladar_estudiante(p_estudiante uuid, p_seccion uuid, p_motivo text default '')
returns uuid
language sql security invoker set search_path = '' as $$ select private.trasladar_estudiante(p_estudiante, p_seccion, p_motivo) $$;

create or replace function public.crear_estudiante(p jsonb)
returns uuid
language sql security invoker set search_path = '' as $$ select private.crear_estudiante(p) $$;

revoke all on function public.secciones_del_colegio(), public.buscar_estudiantes(text),
  public.trasladar_estudiante(uuid, uuid, text), public.crear_estudiante(jsonb) from public, anon;
grant execute on function public.secciones_del_colegio(), public.buscar_estudiantes(text),
  public.trasladar_estudiante(uuid, uuid, text), public.crear_estudiante(jsonb) to authenticated;
