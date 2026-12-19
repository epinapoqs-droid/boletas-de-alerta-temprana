-- Panel de soporte, fase 1 (decisión del usuario, 19/12/2026).
--
-- Las secciones y materias de cada docente las asignan el administrador, los auxiliares y el personal
-- administrativo desde un panel de soporte (/soporte). Esta migración SOLO AGREGA:
--   - docentes.tipo_personal ('docente' | 'administrativo'); todos quedan en 'docente'.
--   - asignaciones.asignado_por, docente_seccion.asignado_por, materias.creado_por (opcionales, auditoría).
--   - soporte_secciones: secciones que sigue cada persona de soporte. Es un FILTRO de trabajo, no un
--     permiso: no entra en private.mis_secciones(), así que no abre boletas ni estudiantes.
--   - Funciones soporte_* (envoltorio público security invoker + lógica en private).
-- No cambia ninguna función, política ni tabla existente. elegir_seccion y asignar_materia siguen
-- funcionando igual (cerrarlas a los docentes es la fase 4, en otra migración).

-- ============ Columnas nuevas ============

alter table public.docentes add column if not exists tipo_personal text not null default 'docente'
  check (tipo_personal in ('docente', 'administrativo'));
alter table public.asignaciones add column if not exists asignado_por uuid references public.docentes(id) on delete set null;
alter table public.docente_seccion add column if not exists asignado_por uuid references public.docentes(id) on delete set null;
alter table public.materias add column if not exists creado_por uuid references public.docentes(id) on delete set null;
create index if not exists asignaciones_asignado_por_idx on public.asignaciones (asignado_por);
create index if not exists docente_seccion_asignado_por_idx on public.docente_seccion (asignado_por);
create index if not exists materias_creado_por_idx on public.materias (creado_por);

-- ============ Secciones que sigue cada persona de soporte ============

create table public.soporte_secciones (
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  docente_id uuid not null references public.docentes(id) on delete cascade,
  seccion_id uuid not null references public.secciones(id) on delete cascade,
  creado_en timestamptz not null default now(),
  primary key (docente_id, seccion_id)
);
create index soporte_secciones_seccion_idx on public.soporte_secciones (seccion_id);
create index soporte_secciones_institucion_idx on public.soporte_secciones (institucion_id);

alter table public.soporte_secciones enable row level security;
create policy "mis secciones de soporte" on public.soporte_secciones for select to authenticated
  using (docente_id = (select private.mi_docente_id()));
revoke all on public.soporte_secciones from anon, authenticated;
grant select on public.soporte_secciones to authenticated;

-- ============ Quién da soporte ============

-- Persona de soporte que llama (admin, auxiliar o administrativo activo), o error 42501.
create or replace function private.soporte_actual(out docente_id uuid, out institucion_id uuid)
language plpgsql stable security definer set search_path = '' as $$
begin
  select d.id, d.institucion_id into docente_id, institucion_id
    from public.docentes d
   where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
     and (d.es_admin or d.es_auxiliar or d.tipo_personal = 'administrativo')
   limit 1;
  if docente_id is null then
    raise exception 'Solo el administrador, los auxiliares y el personal administrativo usan el panel de soporte.' using errcode = '42501';
  end if;
end $$;

-- ============ Consultas del panel ============

-- Personal activo del colegio con cuántas secciones y materias tiene.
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
           (select count(*)::int from public.asignaciones a where a.docente_id = d.id and a.activa),
           coalesce((select string_agg(s.nombre, ', ' order by s.nombre) from public.secciones s
                      where s.docente_guia_id = d.id and s.estado = 'active'), '')
      from public.docentes d
     where d.institucion_id = v_inst and d.estado = 'active'
     order by d.nombre_completo;
end $$;

-- Secciones activas del colegio con su resumen y si la persona de soporte la sigue.
create or replace function private.soporte_secciones()
returns table (id uuid, nombre text, nivel text, nivel_orden int, guia text, estudiantes int, docentes int,
               materias int, sesiones_abiertas int, ultima_lista date, sigo boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.soporte_actual() x;
  return query
    select s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0), coalesce(g.nombre_completo, ''),
           (select count(*)::int from public.matriculas m where m.seccion_id = s.id and m.vigente),
           (select count(*)::int from (
              select ds.docente_id from public.docente_seccion ds where ds.seccion_id = s.id
              union select s.docente_guia_id where s.docente_guia_id is not null) x),
           (select count(*)::int from public.asignaciones a where a.seccion_id = s.id and a.activa),
           (select count(*)::int from public.asistencia_sesiones x where x.seccion_id = s.id and x.eliminado_en is null and x.estado <> 'cerrada'),
           (select max(x.fecha) from public.asistencia_sesiones x where x.seccion_id = s.id and x.eliminado_en is null),
           exists (select 1 from public.soporte_secciones ss where ss.docente_id = v_doc and ss.seccion_id = s.id)
      from public.secciones s
      left join public.niveles n on n.id = s.nivel_id
      left join public.docentes g on g.id = s.docente_guia_id
     where s.institucion_id = v_inst and s.estado = 'active'
     order by coalesce(n.orden, 0), s.nombre;
end $$;

-- Marca o desmarca varias secciones a seguir. Devuelve cuántas cambiaron.
create or replace function private.soporte_secciones_elegir(p_secciones uuid[], p_seguir boolean)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.soporte_actual() x;
  if p_secciones is null or cardinality(p_secciones) = 0 then return 0; end if;
  if exists (select 1 from unnest(p_secciones) u(id)
              where not exists (select 1 from public.secciones s where s.id = u.id and s.institucion_id = v_inst and s.estado = 'active')) then
    raise exception 'Alguna sección no es de tu colegio o no está activa.' using errcode = 'P0002';
  end if;
  if p_seguir then
    insert into public.soporte_secciones (institucion_id, docente_id, seccion_id)
    select v_inst, v_doc, u.id from unnest(p_secciones) u(id)
    on conflict (docente_id, seccion_id) do nothing;
  else
    delete from public.soporte_secciones where docente_id = v_doc and seccion_id = any (p_secciones);
  end if;
  get diagnostics n = row_count;
  return n;
end $$;

-- Secciones y materias de un docente (lo que soporte le ha asignado o lo que trae de la base escolar).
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
                       'sesiones', (select count(*) from public.asistencia_sesiones x where x.asignacion_id = a.id and x.eliminado_en is null))
                     order by m.nombre)
                       from public.asignaciones a join public.materias m on m.id = a.materia_id
                      where a.docente_id = p_docente and a.seccion_id = s.id and a.activa), '[]'::jsonb)
      from una u
      join public.secciones s on s.id = u.seccion_id and s.institucion_id = v_inst and s.estado = 'active'
      left join public.niveles n on n.id = s.nivel_id
     order by coalesce(n.orden, 0), s.nombre;
end $$;

-- Materias del colegio (activas e inactivas) con su materia principal y cuántas asignaciones tienen.
create or replace function private.soporte_materias()
returns table (id uuid, codigo text, nombre text, tipo text, activo boolean, materia_principal_id uuid,
               materia_principal text, asignaciones int, niveles_en_plan int)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  return query
    select m.id, m.codigo, m.nombre, m.tipo, m.activo, m.materia_principal_id, coalesce(p.nombre, ''),
           (select count(*)::int from public.asignaciones a where a.materia_id = m.id and a.activa),
           (select count(*)::int from public.plan_estudios pe where pe.materia_id = m.id)
      from public.materias m
      left join public.materias p on p.id = m.materia_principal_id
     where m.institucion_id = v_inst
     order by m.activo desc, m.nombre;
end $$;

-- Materias asignadas en una sección (de cualquier docente), con el mismo formato que mis_asignaciones,
-- para reutilizar la vista de listas y resúmenes de asistencia.
create or replace function private.soporte_asistencia_seccion(p_seccion uuid)
returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
               lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
               apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst;
  if not found then raise exception 'No encontré esa sección en tu colegio.' using errcode = 'P0002'; end if;
  -- mis_asignaciones(true) ya es la vista de todo el colegio para admin y auxiliares.
  return query select ma.* from private.mis_asignaciones(true) ma where ma.seccion_id = p_seccion;
end $$;

-- ============ Asignar secciones y materias ============

-- Revisa que docente, sección (y materia) sean del colegio de quien asigna y estén activos.
create or replace function private.soporte_validar(p_inst uuid, p_docente uuid, p_seccion uuid, p_materia uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  perform 1 from public.docentes d where d.id = p_docente and d.institucion_id = p_inst and d.estado = 'active';
  if not found then raise exception 'No encontré a esa persona activa en tu colegio.' using errcode = 'P0002'; end if;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = p_inst and s.estado = 'active';
  if not found then raise exception 'No encontré esa sección activa en tu colegio.' using errcode = 'P0002'; end if;
  if p_materia is not null then
    perform 1 from public.materias m where m.id = p_materia and m.institucion_id = p_inst and m.activo;
    if not found then raise exception 'No encontré esa materia activa en tu colegio.' using errcode = 'P0002'; end if;
  end if;
end $$;

-- Asigna (o quita) una sección a un docente: la ve en «Mis secciones» y puede hacer boletas ahí.
create or replace function private.soporte_asignar_seccion(p_docente uuid, p_seccion uuid, p_asignar boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid; v_inst uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_yo, v_inst from private.soporte_actual() x;
  perform private.soporte_validar(v_inst, p_docente, p_seccion, null);
  if p_asignar then
    insert into public.docente_seccion (docente_id, seccion_id, rol, asignado_por)
    values (p_docente, p_seccion, 'docente', v_yo)
    on conflict (docente_id, seccion_id) do nothing;
  else
    if exists (select 1 from public.secciones s where s.id = p_seccion and s.docente_guia_id = p_docente)
       or exists (select 1 from public.docente_seccion ds where ds.seccion_id = p_seccion and ds.docente_id = p_docente and ds.rol = 'guia') then
      raise exception 'Es el docente guía de esa sección; el guía lo cambia el administrador.' using errcode = 'P0001';
    end if;
    select count(*) into n from public.asignaciones a where a.docente_id = p_docente and a.seccion_id = p_seccion and a.activa;
    if n > 0 then
      raise exception 'Tiene % materia(s) en esa sección: quítaselas primero.', n using errcode = 'P0001';
    end if;
    delete from public.docente_seccion where docente_id = p_docente and seccion_id = p_seccion and rol <> 'guia';
  end if;
end $$;

-- Asigna (o quita) una materia de una sección a un docente. Asignar también le asigna la sección.
-- Quitar no borra la asistencia: con sesiones la asignación queda inactiva; sin sesiones se borra.
-- Si era su última materia en esa sección y no es el guía, también se le quita la sección.
create or replace function private.soporte_asignar_materia(p_docente uuid, p_seccion uuid, p_materia uuid, p_asignar boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid; v_inst uuid; v_id uuid;
begin
  select x.docente_id, x.institucion_id into v_yo, v_inst from private.soporte_actual() x;
  perform private.soporte_validar(v_inst, p_docente, p_seccion, case when p_asignar then p_materia end);
  if p_asignar then
    insert into public.asignaciones (institucion_id, docente_id, seccion_id, materia_id, activa, asignado_por)
    values (v_inst, p_docente, p_seccion, p_materia, true, v_yo)
    on conflict (docente_id, seccion_id, materia_id) do update set activa = true, asignado_por = excluded.asignado_por
    returning id into v_id;
    insert into public.docente_seccion (docente_id, seccion_id, rol, asignado_por)
    values (p_docente, p_seccion, 'docente', v_yo)
    on conflict (docente_id, seccion_id) do nothing;
  else
    update public.asignaciones a set activa = false
     where a.docente_id = p_docente and a.seccion_id = p_seccion and a.materia_id = p_materia
       and a.institucion_id = v_inst
    returning a.id into v_id;
    if v_id is null then raise exception 'Esa persona no tiene esa materia en esa sección.' using errcode = 'P0002'; end if;
    delete from public.asignaciones a where a.id = v_id
       and not exists (select 1 from public.asistencia_sesiones s where s.asignacion_id = a.id);
    if not exists (select 1 from public.asignaciones a where a.docente_id = p_docente and a.seccion_id = p_seccion and a.activa)
       and not exists (select 1 from public.secciones s where s.id = p_seccion and s.docente_guia_id = p_docente) then
      delete from public.docente_seccion where docente_id = p_docente and seccion_id = p_seccion and rol = 'docente';
    end if;
  end if;
  return v_id;
end $$;

-- ============ Materias ============

-- Revisa la materia principal (para materias de apoyo como FAE → Matemática).
create or replace function private.soporte_validar_principal(p_inst uuid, p_materia uuid, p_principal uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_principal is null then return; end if;
  if p_principal = p_materia then raise exception 'Una materia no puede ser de apoyo de sí misma.' using errcode = 'P0001'; end if;
  perform 1 from public.materias m where m.id = p_principal and m.institucion_id = p_inst and m.activo and m.materia_principal_id is null;
  if not found then
    raise exception 'La materia principal debe ser una materia activa de tu colegio que no sea de apoyo.' using errcode = 'P0001';
  end if;
  if p_materia is not null and exists (select 1 from public.materias m where m.materia_principal_id = p_materia) then
    raise exception 'Esta materia ya es principal de otras materias de apoyo; no puede ser de apoyo.' using errcode = 'P0001';
  end if;
end $$;

-- Crea una materia suelta. p: {codigo, nombre, tipo?, materia_principal_id?}
create or replace function private.soporte_crear_materia(p jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_yo uuid; v_inst uuid; v_id uuid;
        v_codigo text := upper(btrim(coalesce(p->>'codigo', '')));
        v_nombre text := btrim(coalesce(p->>'nombre', ''));
        v_tipo text := coalesce(nullif(btrim(coalesce(p->>'tipo', '')), ''), 'basica');
        v_principal uuid := nullif(p->>'materia_principal_id', '')::uuid;
begin
  select x.docente_id, x.institucion_id into v_yo, v_inst from private.soporte_actual() x;
  if v_codigo !~ '^[A-Z0-9_]{1,12}$' then
    raise exception 'El código lleva de 1 a 12 letras sin tildes, números o guion bajo (ej. MAT, FAE_MAT).' using errcode = 'P0001';
  end if;
  if char_length(v_nombre) not between 1 and 120 then raise exception 'Escribe el nombre de la materia (máximo 120 caracteres).' using errcode = 'P0001'; end if;
  if char_length(v_tipo) > 30 then raise exception 'El tipo admite máximo 30 caracteres.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.materias m where m.institucion_id = v_inst and m.codigo = v_codigo) then
    raise exception 'Ya existe una materia con el código %.', v_codigo using errcode = 'P0001';
  end if;
  perform private.soporte_validar_principal(v_inst, null, v_principal);
  insert into public.materias (institucion_id, codigo, nombre, tipo, activo, materia_principal_id, creado_por)
  values (v_inst, v_codigo, v_nombre, v_tipo, true, v_principal, v_yo)
  returning id into v_id;
  return v_id;
end $$;

-- Edita nombre, tipo, materia principal o activo. El código no cambia (lo usan el catálogo y el Registro).
create or replace function private.soporte_editar_materia(p_materia uuid, p jsonb)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inst uuid; m record; n int;
        v_nombre text; v_tipo text; v_principal uuid; v_activo boolean;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  select * into m from public.materias where id = p_materia and institucion_id = v_inst;
  if m.id is null then raise exception 'No encontré esa materia en tu colegio.' using errcode = 'P0002'; end if;
  v_nombre := case when p ? 'nombre' then btrim(coalesce(p->>'nombre', '')) else m.nombre end;
  v_tipo := case when p ? 'tipo' then coalesce(nullif(btrim(coalesce(p->>'tipo', '')), ''), 'basica') else m.tipo end;
  v_principal := case when p ? 'materia_principal_id' then nullif(p->>'materia_principal_id', '')::uuid else m.materia_principal_id end;
  v_activo := case when p ? 'activo' then (p->>'activo')::boolean else m.activo end;
  if char_length(v_nombre) not between 1 and 120 then raise exception 'Escribe el nombre de la materia (máximo 120 caracteres).' using errcode = 'P0001'; end if;
  if char_length(v_tipo) > 30 then raise exception 'El tipo admite máximo 30 caracteres.' using errcode = 'P0001'; end if;
  if v_principal is distinct from m.materia_principal_id then
    perform private.soporte_validar_principal(v_inst, p_materia, v_principal);
  end if;
  if m.activo and not v_activo then
    select count(*) into n from public.asignaciones a where a.materia_id = p_materia and a.activa;
    if n > 0 then
      raise exception 'La tienen % asignación(es) activas: quítasela primero a esos docentes.', n using errcode = 'P0001';
    end if;
  end if;
  update public.materias set nombre = v_nombre, tipo = v_tipo, materia_principal_id = v_principal, activo = v_activo
   where id = p_materia;
end $$;

-- ============ Permisos de las funciones ============

revoke all on function private.soporte_actual(), private.soporte_docentes(), private.soporte_secciones(),
  private.soporte_secciones_elegir(uuid[], boolean), private.soporte_asignaciones_docente(uuid), private.soporte_materias(),
  private.soporte_asistencia_seccion(uuid), private.soporte_validar(uuid, uuid, uuid, uuid),
  private.soporte_asignar_seccion(uuid, uuid, boolean), private.soporte_asignar_materia(uuid, uuid, uuid, boolean),
  private.soporte_validar_principal(uuid, uuid, uuid), private.soporte_crear_materia(jsonb), private.soporte_editar_materia(uuid, jsonb)
  from public, anon;
grant execute on function private.soporte_actual(), private.soporte_docentes(), private.soporte_secciones(),
  private.soporte_secciones_elegir(uuid[], boolean), private.soporte_asignaciones_docente(uuid), private.soporte_materias(),
  private.soporte_asistencia_seccion(uuid), private.soporte_validar(uuid, uuid, uuid, uuid),
  private.soporte_asignar_seccion(uuid, uuid, boolean), private.soporte_asignar_materia(uuid, uuid, uuid, boolean),
  private.soporte_validar_principal(uuid, uuid, uuid), private.soporte_crear_materia(jsonb), private.soporte_editar_materia(uuid, jsonb)
  to authenticated;

-- ============ Envoltorios públicos (los que llama la app por RPC) ============

create or replace function public.soporte_docentes()
  returns table (id uuid, nombre text, correo text, es_admin boolean, es_auxiliar boolean, tipo_personal text,
                 secciones int, materias int, guia_de text)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_docentes() $$;
create or replace function public.soporte_secciones()
  returns table (id uuid, nombre text, nivel text, nivel_orden int, guia text, estudiantes int, docentes int,
                 materias int, sesiones_abiertas int, ultima_lista date, sigo boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_secciones() $$;
create or replace function public.soporte_secciones_elegir(p_secciones uuid[], p_seguir boolean) returns int
  language sql security invoker set search_path = '' as $$ select private.soporte_secciones_elegir(p_secciones, p_seguir) $$;
create or replace function public.soporte_asignaciones_docente(p_docente uuid)
  returns table (seccion_id uuid, seccion text, nivel text, nivel_orden int, es_guia boolean, rol text, materias jsonb)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_asignaciones_docente(p_docente) $$;
create or replace function public.soporte_materias()
  returns table (id uuid, codigo text, nombre text, tipo text, activo boolean, materia_principal_id uuid,
                 materia_principal text, asignaciones int, niveles_en_plan int)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_materias() $$;
create or replace function public.soporte_asistencia_seccion(p_seccion uuid)
  returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
                 lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
                 apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_asistencia_seccion(p_seccion) $$;
create or replace function public.soporte_asignar_seccion(p_docente uuid, p_seccion uuid, p_asignar boolean) returns void
  language sql security invoker set search_path = '' as $$ select private.soporte_asignar_seccion(p_docente, p_seccion, p_asignar) $$;
create or replace function public.soporte_asignar_materia(p_docente uuid, p_seccion uuid, p_materia uuid, p_asignar boolean) returns uuid
  language sql security invoker set search_path = '' as $$ select private.soporte_asignar_materia(p_docente, p_seccion, p_materia, p_asignar) $$;
create or replace function public.soporte_crear_materia(p jsonb) returns uuid
  language sql security invoker set search_path = '' as $$ select private.soporte_crear_materia(p) $$;
create or replace function public.soporte_editar_materia(p_materia uuid, p jsonb) returns void
  language sql security invoker set search_path = '' as $$ select private.soporte_editar_materia(p_materia, p) $$;

revoke all on function public.soporte_docentes(), public.soporte_secciones(), public.soporte_secciones_elegir(uuid[], boolean),
  public.soporte_asignaciones_docente(uuid), public.soporte_materias(), public.soporte_asistencia_seccion(uuid),
  public.soporte_asignar_seccion(uuid, uuid, boolean), public.soporte_asignar_materia(uuid, uuid, uuid, boolean),
  public.soporte_crear_materia(jsonb), public.soporte_editar_materia(uuid, jsonb) from public, anon;
grant execute on function public.soporte_docentes(), public.soporte_secciones(), public.soporte_secciones_elegir(uuid[], boolean),
  public.soporte_asignaciones_docente(uuid), public.soporte_materias(), public.soporte_asistencia_seccion(uuid),
  public.soporte_asignar_seccion(uuid, uuid, boolean), public.soporte_asignar_materia(uuid, uuid, uuid, boolean),
  public.soporte_crear_materia(jsonb), public.soporte_editar_materia(uuid, jsonb) to authenticated;
