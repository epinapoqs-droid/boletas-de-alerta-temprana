-- Registro de asistencia por docente y activación automática de la boleta ATO (2026-12-15).
--
-- Decisiones del usuario:
--   - Se construye en la app web (Supabase): cada docente pasa lista con su cuenta.
--   - Códigos del REAC 2026, iguales al Registro Académico: P presente (no se guarda), T tardía,
--     AI ausencia injustificada, J justificada, E escapada. Solo AI y E cuentan como ausentismo.
--   - Modelo "presente por defecto": se guardan solo las excepciones, una fila por estudiante y lección.
--   - Al CERRAR una sesión, si un estudiante suma 3 sesiones seguidas de la misma materia y sección
--     ausente en todas sus lecciones (AI o E), la boleta ATO se crea sola en estado "Activada" con el
--     indicador 7 «Ausentismo recurrente» (o se le agrega el 7 a su boleta abierta) y se avisa al
--     docente guía y a quien cerró la sesión.
--   - Catálogo de materias, plan de estudios por nivel y bloques horarios: se cargan desde el JSON
--     catalogo_materias_por_nivel (v1.2) con importar_catalogo().
--   - Materias de apoyo (FAE → Matemática, campo "apoya_a" del catálogo): su asistencia suma al total de
--     la materia principal de la sección, la racha de 3 ausencias es una sola (Matemática + FAE) y el
--     profesor de la materia principal ve en su resumen el total. Solo en materias de apoyo existe la marca
--     PN = «presente, no trabajó» (P en rojo): cuenta como presente; informa al docente de la materia principal.
--   - Períodos como en el Registro Académico (current_period, I o II Período), pero del COLEGIO: lo cambian el
--     administrador o los auxiliares (así Matemática y FAE nunca quedan en períodos distintos). Cada sesión
--     queda marcada con el período en que se abrió y el resumen se ve por período (o todo el año).
--   - Docentes auxiliares (docentes.es_auxiliar, los marca el admin): llevan la asistencia del colegio; ven toda
--     la asistencia (incluida la P roja de FAE), justifican ausencias de cualquier sección y cambian el período.
--   - Dos justificaciones POR APARTE (decisión del usuario):
--       · OFICIAL: la hacen los auxiliares (o el admin). Cambia AI → J en la base: cuenta para el ausentismo
--         oficial, el ATO, el respaldo y lo que verá la familia.
--       · DEL DOCENTE: en su registro propio (asistencia_justif_docente). NO toca la base oficial; solo cambia el
--         resumen y la nota que ve ese docente (justificadas_propias, ausentismo_docente, nota_docente).
--
-- Escritura solo por funciones (security definer, esquema private) que revisan permisos; las tablas
-- solo se leen con RLS. Todas las tablas nuevas tienen institucion_id (respaldo y restauración).

-- ============ Docentes auxiliares (llevan la asistencia) ============

alter table public.docentes add column if not exists es_auxiliar boolean not null default false;

-- ============ Catálogo académico ============

create table public.materias (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  codigo text not null check (codigo ~ '^[A-Z0-9_]{1,12}$'),
  nombre text not null check (char_length(nombre) between 1 and 120),
  tipo text not null default 'basica' check (char_length(tipo) <= 30),
  activo boolean not null default true,
  materia_principal_id uuid references public.materias(id) on delete set null,   -- FAE → Matemática
  check (materia_principal_id is distinct from id),
  unique (institucion_id, codigo)
);
create index on public.materias (materia_principal_id);

create table public.plan_estudios (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  nivel_id uuid not null references public.niveles(id) on delete cascade,
  materia_id uuid not null references public.materias(id) on delete cascade,
  lecciones_semana int not null check (lecciones_semana between 1 and 12),
  solo_algunas_secciones boolean not null default false,
  grupo text check (grupo is null or char_length(grupo) <= 30),     -- p. ej. 'AI+VC': la sección se divide
  unique (nivel_id, materia_id)
);
create index on public.plan_estudios (materia_id);

create table public.bloques_horario (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  numero int not null check (numero between 1 and 16),
  hora_inicio time not null,
  hora_fin time not null,
  par int,
  check (hora_fin > hora_inicio),
  unique (institucion_id, numero)
);

-- ============ Asignaciones docente – sección – materia ============

create table public.asignaciones (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  docente_id uuid not null references public.docentes(id) on delete cascade,
  seccion_id uuid not null references public.secciones(id) on delete cascade,
  materia_id uuid not null references public.materias(id) on delete restrict,
  activa boolean not null default true,
  grupo_dividido boolean not null default false,   -- true: solo pasa lista a los estudiantes de asignacion_estudiantes
  creado_en timestamptz not null default now(),
  unique (docente_id, seccion_id, materia_id)
);
create index on public.asignaciones (seccion_id);
create index on public.asignaciones (materia_id);

create table public.asignacion_estudiantes (
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  asignacion_id uuid not null references public.asignaciones(id) on delete cascade,
  estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
  primary key (asignacion_id, estudiante_id)
);
create index on public.asignacion_estudiantes (estudiante_id);

-- ============ Asistencia ============

create table public.asistencia_sesiones (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  asignacion_id uuid not null references public.asignaciones(id) on delete restrict,
  seccion_id uuid not null references public.secciones(id) on delete restrict,
  materia_id uuid not null references public.materias(id) on delete restrict,
  docente_id uuid references public.docentes(id) on delete set null,
  fecha date not null,
  bloque_inicio int check (bloque_inicio between 1 and 16),
  cantidad_lecciones int not null check (cantidad_lecciones between 1 and 12),
  periodo int not null default 1 check (periodo in (1, 2)),
  estado text not null default 'abierta' check (estado in ('abierta', 'cerrada', 'reabierta')),
  confirmada_en timestamptz,
  confirmada_por uuid references public.docentes(id) on delete set null,
  reabierta_en timestamptz,
  reabierta_por uuid references public.docentes(id) on delete set null,
  motivo_reapertura text check (motivo_reapertura is null or char_length(motivo_reapertura) <= 500),
  eliminado_en timestamptz,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);
create unique index asistencia_sesion_unica on public.asistencia_sesiones (asignacion_id, fecha, bloque_inicio)
  nulls not distinct where eliminado_en is null;
create index on public.asistencia_sesiones (seccion_id, fecha);
create index on public.asistencia_sesiones (docente_id, fecha);
create index on public.asistencia_sesiones (materia_id);
create index on public.asistencia_sesiones (institucion_id);

-- Ajustes de asistencia del colegio: período de trabajo (I o II), lo cambian admin o auxiliares.
create table public.asistencia_ajustes (
  institucion_id uuid primary key references public.instituciones(id) on delete restrict,
  periodo_actual int not null default 1 check (periodo_actual in (1, 2)),
  cambiado_por uuid references public.docentes(id) on delete set null,
  cambiado_en timestamptz not null default now()
);

-- Lista congelada: estudiantes de la sección (o del grupo) al abrir la sesión.
create table public.asistencia_lista (
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  sesion_id uuid not null references public.asistencia_sesiones(id) on delete cascade,
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  agregado_manual boolean not null default false,
  primary key (sesion_id, estudiante_id)
);
create index on public.asistencia_lista (estudiante_id);

create table public.asistencia_excepciones (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  sesion_id uuid not null,
  estudiante_id uuid not null,
  numero_leccion int not null check (numero_leccion between 1 and 12),
  estado text not null check (estado in ('T', 'AI', 'J', 'E', 'PN')),   -- PN = presente, no trabajó (solo apoyo)
  minutos_retraso int check (minutos_retraso is null or (estado = 'T' and minutos_retraso between 1 and 120)),
  nota text not null default '' check (char_length(nota) <= 300),
  creado_por uuid references public.docentes(id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (sesion_id, estudiante_id, numero_leccion),
  foreign key (sesion_id, estudiante_id) references public.asistencia_lista (sesion_id, estudiante_id) on delete cascade
);
create index on public.asistencia_excepciones (estudiante_id, sesion_id);

-- Justificaciones del docente en SU registro (no cambian asistencia_excepciones ni el ATO).
-- Una fila por sesión y estudiante: cubre las lecciones AI de ese estudiante en esa sesión.
create table public.asistencia_justif_docente (
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  sesion_id uuid not null references public.asistencia_sesiones(id) on delete restrict,
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  docente_id uuid references public.docentes(id) on delete set null,
  motivo text not null check (char_length(motivo) between 1 and 300),
  creado_en timestamptz not null default now(),
  primary key (sesion_id, estudiante_id)
);
create index on public.asistencia_justif_docente (estudiante_id);
create index on public.asistencia_justif_docente (docente_id);

-- Historial inmutable: lo escriben solo los disparadores.
create table public.asistencia_historial (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  sesion_id uuid not null references public.asistencia_sesiones(id) on delete restrict,
  estudiante_id uuid references public.estudiantes(id) on delete restrict,
  numero_leccion int,
  accion text not null check (accion in ('abrir', 'crear', 'modificar', 'eliminar', 'justificar', 'cerrar', 'reabrir',
                                         'agregar_estudiante', 'cambiar_lecciones', 'eliminar_sesion')),
  estado_anterior text,
  estado_nuevo text,
  docente_id uuid references public.docentes(id) on delete set null,
  motivo text,
  cambiado_en timestamptz not null default now()
);
create index on public.asistencia_historial (sesion_id);
create index on public.asistencia_historial (estudiante_id, cambiado_en);

-- Avisos para los docentes (boleta ATO creada o alerta agregada por ausencias).
create table public.asistencia_avisos (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  docente_id uuid not null references public.docentes(id) on delete cascade,
  estudiante_id uuid references public.estudiantes(id) on delete cascade,
  boleta_id uuid references public.boletas(id) on delete set null,
  sesion_id uuid references public.asistencia_sesiones(id) on delete set null,
  tipo text not null check (tipo in ('ato_creada', 'ato_alerta_agregada')),
  texto text not null check (char_length(texto) <= 600),
  creado_en timestamptz not null default now(),
  leido_en timestamptz
);
create index on public.asistencia_avisos (docente_id, leido_en);
create index on public.asistencia_avisos (estudiante_id);
create index on public.asistencia_avisos (boleta_id);
create index on public.asistencia_avisos (sesion_id);

-- Qué sesión disparó qué boleta (evita repetir al cerrar dos veces la misma sesión).
create table public.asistencia_ato_disparos (
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  sesion_id uuid not null references public.asistencia_sesiones(id) on delete restrict,
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  boleta_id uuid references public.boletas(id) on delete set null,
  accion text not null check (accion in ('creada', 'alerta_agregada', 'ya_tenia')),
  fechas date[] not null,
  creado_en timestamptz not null default now(),
  primary key (sesion_id, estudiante_id)
);
create index on public.asistencia_ato_disparos (estudiante_id);
create index on public.asistencia_ato_disparos (boleta_id);

-- ============ Funciones auxiliares ============

-- Restaurar un respaldo: el script de restauración pone asistencia.restaurando = 'si' en su transacción.
create or replace function private.restaurando()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(current_setting('asistencia.restaurando', true), '') = 'si'
$$;

create or replace function private.hoy_cr()
returns date language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Costa_Rica')::date
$$;

-- Materia «familia»: la principal si es de apoyo (FAE → Matemática); si no, ella misma.
create or replace function private.materia_familia(p_materia uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select coalesce(m.materia_principal_id, m.id) from public.materias m where m.id = p_materia
$$;

create or replace function private.es_apoyo(p_materia uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select m.materia_principal_id is not null from public.materias m where m.id = p_materia), false)
$$;

create or replace function private.soy_guia_de(p_seccion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.secciones s
    join public.docentes d on d.id = s.docente_guia_id
    where s.id = p_seccion and d.auth_user_id = (select auth.uid()) and d.estado = 'active')
  or exists (
    select 1 from public.docente_seccion ds
    join public.docentes d on d.id = ds.docente_id
    where ds.seccion_id = p_seccion and ds.rol = 'guia' and d.auth_user_id = (select auth.uid()) and d.estado = 'active')
$$;

create or replace function private.soy_auxiliar_de(p_institucion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.docentes d
    where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
      and d.es_auxiliar and d.institucion_id = p_institucion)
$$;

create or replace function private.periodo_del_colegio(p_institucion uuid)
returns int language sql stable security definer set search_path = '' as $$
  select coalesce((select a.periodo_actual from public.asistencia_ajustes a where a.institucion_id = p_institucion), 1)
$$;

create or replace function private.puedo_ver_asignacion(p_asignacion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.asignaciones a
    where a.id = p_asignacion
      and (a.docente_id = private.mi_docente_id() or private.soy_admin_de(a.institucion_id) or private.soy_auxiliar_de(a.institucion_id)
           or private.soy_guia_de(a.seccion_id)))
$$;

create or replace function private.puedo_ver_sesion(p_sesion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.asistencia_sesiones s
    where s.id = p_sesion
      and (s.docente_id = private.mi_docente_id() or private.soy_admin_de(s.institucion_id) or private.soy_auxiliar_de(s.institucion_id)
           or private.soy_guia_de(s.seccion_id)))
$$;

-- ============ Disparadores ============

create or replace function private.asistencia_exc_antes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_s record; v_sesion uuid;
begin
  if private.restaurando() then return coalesce(new, old); end if;
  v_sesion := coalesce(new.sesion_id, old.sesion_id);
  select estado, cantidad_lecciones, eliminado_en into v_s from public.asistencia_sesiones where id = v_sesion;
  if v_s.eliminado_en is not null then
    raise exception 'Esa sesión fue eliminada.' using errcode = 'P0001';
  end if;
  if v_s.estado = 'cerrada' and coalesce(current_setting('asistencia.permitir_cerrada', true), '') <> 'si' then
    raise exception 'La sesión ya está cerrada: reábrela para cambiar la asistencia.' using errcode = 'P0001';
  end if;
  if tg_op <> 'DELETE' then
    if new.numero_leccion > v_s.cantidad_lecciones then
      raise exception 'La lección % no existe: la sesión tiene % lección(es).', new.numero_leccion, v_s.cantidad_lecciones using errcode = 'P0001';
    end if;
    if new.estado = 'PN' and not exists (
         select 1 from public.asistencia_sesiones s join public.materias m on m.id = s.materia_id
          where s.id = new.sesion_id and m.materia_principal_id is not null) then
      raise exception 'La marca «presente, no trabajó» (P roja) solo existe en materias de apoyo como FAE.' using errcode = 'P0001';
    end if;
    if tg_op = 'UPDATE' then new.actualizado_en := now(); end if;
    if new.estado <> 'T' then new.minutos_retraso := null; end if;
  end if;
  return coalesce(new, old);
end $$;

create or replace function private.asistencia_exc_despues()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_accion text;
begin
  if private.restaurando() then return null; end if;
  v_accion := case
    when coalesce(current_setting('asistencia.accion', true), '') = 'justificar' then 'justificar'
    when tg_op = 'INSERT' then 'crear' when tg_op = 'UPDATE' then 'modificar' else 'eliminar' end;
  if tg_op = 'UPDATE' and new.estado is not distinct from old.estado and new.minutos_retraso is not distinct from old.minutos_retraso then
    return null;
  end if;
  insert into public.asistencia_historial (institucion_id, sesion_id, estudiante_id, numero_leccion, accion, estado_anterior, estado_nuevo, docente_id, motivo)
  values (coalesce(new.institucion_id, old.institucion_id), coalesce(new.sesion_id, old.sesion_id), coalesce(new.estudiante_id, old.estudiante_id),
          coalesce(new.numero_leccion, old.numero_leccion), v_accion,
          case when tg_op = 'INSERT' then 'P' else old.estado end,
          case when tg_op = 'DELETE' then 'P' else new.estado end,
          private.mi_docente_id(), nullif(current_setting('asistencia.motivo', true), ''));
  return null;
end $$;

create trigger asistencia_exc_antes before insert or update or delete on public.asistencia_excepciones
  for each row execute function private.asistencia_exc_antes();
create trigger asistencia_exc_despues after insert or update or delete on public.asistencia_excepciones
  for each row execute function private.asistencia_exc_despues();

create or replace function private.asistencia_sesion_antes()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.restaurando() then return new; end if;
  new.actualizado_en := now();
  if new.cantidad_lecciones < old.cantidad_lecciones and exists (
       select 1 from public.asistencia_excepciones e where e.sesion_id = new.id and e.numero_leccion > new.cantidad_lecciones) then
    raise exception 'Hay asistencia marcada en lecciones que quedarían fuera: quítala antes de bajar a % lección(es).', new.cantidad_lecciones using errcode = 'P0001';
  end if;
  return new;
end $$;

create or replace function private.asistencia_sesion_despues()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_doc uuid := private.mi_docente_id(); v_motivo text := nullif(current_setting('asistencia.motivo', true), '');
begin
  if private.restaurando() then return null; end if;
  if tg_op = 'INSERT' then
    insert into public.asistencia_historial (institucion_id, sesion_id, accion, estado_nuevo, docente_id)
    values (new.institucion_id, new.id, 'abrir', new.cantidad_lecciones || ' lección(es)', v_doc);
    return null;
  end if;
  if new.estado is distinct from old.estado then
    insert into public.asistencia_historial (institucion_id, sesion_id, accion, estado_anterior, estado_nuevo, docente_id, motivo)
    values (new.institucion_id, new.id, case when new.estado = 'cerrada' then 'cerrar' else 'reabrir' end, old.estado, new.estado, v_doc, v_motivo);
  end if;
  if new.cantidad_lecciones is distinct from old.cantidad_lecciones then
    insert into public.asistencia_historial (institucion_id, sesion_id, accion, estado_anterior, estado_nuevo, docente_id, motivo)
    values (new.institucion_id, new.id, 'cambiar_lecciones', old.cantidad_lecciones::text, new.cantidad_lecciones::text, v_doc, v_motivo);
  end if;
  if new.eliminado_en is not null and old.eliminado_en is null then
    insert into public.asistencia_historial (institucion_id, sesion_id, accion, docente_id, motivo)
    values (new.institucion_id, new.id, 'eliminar_sesion', v_doc, v_motivo);
  end if;
  return null;
end $$;

create trigger asistencia_sesion_antes before update on public.asistencia_sesiones
  for each row execute function private.asistencia_sesion_antes();
create trigger asistencia_sesion_despues after insert or update on public.asistencia_sesiones
  for each row execute function private.asistencia_sesion_despues();

create or replace function private.asistencia_lista_despues()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.restaurando() or not new.agregado_manual then return null; end if;
  insert into public.asistencia_historial (institucion_id, sesion_id, estudiante_id, accion, docente_id, motivo)
  values (new.institucion_id, new.sesion_id, new.estudiante_id, 'agregar_estudiante', private.mi_docente_id(), nullif(current_setting('asistencia.motivo', true), ''));
  return null;
end $$;

create trigger asistencia_lista_despues after insert on public.asistencia_lista
  for each row execute function private.asistencia_lista_despues();

-- ============ Lógica (security definer) ============

-- Carga el catálogo (JSON catalogo_materias_por_nivel). Solo administrador. Simulacro si p_aplicar = false.
create or replace function private.importar_catalogo(p jsonb, p_aplicar boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_admin boolean;
  m jsonb; f jsonb; b jsonb; k text; v_nivel uuid; v_mat text; v_grupo text;
  n_mat int := 0; n_plan int := 0; n_blo int := 0; sin_nivel text[] := '{}'; sin_materia text[] := '{}';
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if not v_admin then raise exception 'Solo el administrador carga el catálogo de materias.' using errcode = '42501'; end if;
  if p->>'modulo' is distinct from 'catalogo_academico' or jsonb_typeof(p->'materias') <> 'array' then
    raise exception 'El archivo no es un catálogo de materias (falta "modulo": "catalogo_academico").' using errcode = 'P0001';
  end if;

  for m in select * from jsonb_array_elements(p->'materias') loop
    if coalesce(m->>'codigo', '') !~ '^[A-Z0-9_]{1,12}$' or coalesce(m->>'nombre', '') = '' then
      raise exception 'Materia con código o nombre inválido: %', m using errcode = 'P0001';
    end if;
    n_mat := n_mat + 1;
    if p_aplicar then
      insert into public.materias (institucion_id, codigo, nombre, tipo, activo)
      values (v_inst, m->>'codigo', m->>'nombre', coalesce(m->>'tipo', 'basica'), true)
      on conflict (institucion_id, codigo) do update set nombre = excluded.nombre, tipo = excluded.tipo, activo = true;
    end if;
  end loop;

  -- Materias de apoyo: "apoya_a": "MAT" (código de la principal).
  for m in select * from jsonb_array_elements(p->'materias') loop
    if coalesce(m->>'apoya_a', '') <> '' and not exists (select 1 from jsonb_array_elements(p->'materias') x where x->>'codigo' = m->>'apoya_a') then
      sin_materia := sin_materia || (m->>'apoya_a'); continue;
    end if;
    if p_aplicar then
      update public.materias mm
         set materia_principal_id = (select pr.id from public.materias pr where pr.institucion_id = v_inst and pr.codigo = nullif(m->>'apoya_a', ''))
       where mm.institucion_id = v_inst and mm.codigo = m->>'codigo';
    end if;
  end loop;

  if p_aplicar then
    delete from public.plan_estudios where institucion_id = v_inst;
  end if;
  for k in select jsonb_object_keys(coalesce(p->'plan_por_nivel', '{}'::jsonb)) loop
    select n.id into v_nivel from public.niveles n
     where n.institucion_id = v_inst and n.nivel = case when k ~ '^\d+$' then k::int end and n.estado = 'active'
     order by n.orden limit 1;
    if v_nivel is null then sin_nivel := sin_nivel || k; continue; end if;
    for f in select * from jsonb_array_elements(p->'plan_por_nivel'->k->'materias') loop
      v_grupo := case when position('+' in f->>'materia') > 0 then f->>'materia' end;
      for v_mat in select unnest(string_to_array(f->>'materia', '+')) loop
        if not exists (select 1 from jsonb_array_elements(p->'materias') x where x->>'codigo' = v_mat) then
          sin_materia := sin_materia || v_mat; continue;
        end if;
        n_plan := n_plan + 1;
        if p_aplicar then
          insert into public.plan_estudios (institucion_id, nivel_id, materia_id, lecciones_semana, solo_algunas_secciones, grupo)
          select v_inst, v_nivel, mm.id, (f->>'lecciones_semana')::int, coalesce((f->>'solo_algunas_secciones')::boolean, false), v_grupo
            from public.materias mm where mm.institucion_id = v_inst and mm.codigo = v_mat
          on conflict (nivel_id, materia_id) do update set lecciones_semana = excluded.lecciones_semana,
             solo_algunas_secciones = excluded.solo_algunas_secciones, grupo = excluded.grupo;
        end if;
      end loop;
    end loop;
  end loop;

  for b in select * from jsonb_array_elements(coalesce(p->'bloques_horario'->'bloques', '[]'::jsonb)) loop
    n_blo := n_blo + 1;
    if p_aplicar then
      insert into public.bloques_horario (institucion_id, numero, hora_inicio, hora_fin, par)
      values (v_inst, (b->>'numero')::int, (b->>'inicio')::time, (b->>'fin')::time, (b->>'par')::int)
      on conflict (institucion_id, numero) do update set hora_inicio = excluded.hora_inicio, hora_fin = excluded.hora_fin, par = excluded.par;
    end if;
  end loop;

  return jsonb_build_object('aplicado', p_aplicar, 'materias', n_mat, 'plan', n_plan, 'bloques', n_blo,
                            'niveles_sin_coincidencia', to_jsonb(sin_nivel), 'materias_desconocidas', to_jsonb(sin_materia));
end $$;

-- Materias que el docente puede tomar en una sección (las del plan del nivel primero).
create or replace function private.materias_de_seccion(p_seccion uuid)
returns table (materia_id uuid, codigo text, nombre text, lecciones_semana int, grupo text, en_plan boolean, mia boolean, otros text)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.puedo_ver_seccion(p_seccion) then
    raise exception 'Primero marca esa sección como tuya en «Secciones».' using errcode = '42501';
  end if;
  return query
    select m.id, m.codigo, m.nombre, pe.lecciones_semana, pe.grupo, pe.id is not null,
           exists (select 1 from public.asignaciones a where a.seccion_id = p_seccion and a.materia_id = m.id and a.docente_id = v_doc and a.activa),
           coalesce((select string_agg(d.nombre_completo, ', ' order by d.nombre_completo)
                       from public.asignaciones a join public.docentes d on d.id = a.docente_id
                      where a.seccion_id = p_seccion and a.materia_id = m.id and a.activa and a.docente_id <> v_doc), '')
      from public.materias m
      join public.secciones s on s.id = p_seccion
      left join public.plan_estudios pe on pe.materia_id = m.id and pe.nivel_id = s.nivel_id
     where m.institucion_id = v_inst and m.activo
     order by (pe.id is null), m.nombre;
end $$;

create or replace function private.asignar_materia(p_seccion uuid, p_materia uuid, p_asignar boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_id uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.puedo_ver_seccion(p_seccion) then
    raise exception 'Primero marca esa sección como tuya en «Secciones».' using errcode = '42501';
  end if;
  perform 1 from public.materias m where m.id = p_materia and m.institucion_id = v_inst and m.activo;
  if not found then raise exception 'No encontré esa materia en tu colegio.' using errcode = 'P0002'; end if;
  if p_asignar then
    insert into public.asignaciones (institucion_id, docente_id, seccion_id, materia_id, activa)
    values (v_inst, v_doc, p_seccion, p_materia, true)
    on conflict (docente_id, seccion_id, materia_id) do update set activa = true
    returning id into v_id;
  else
    update public.asignaciones set activa = false
     where docente_id = v_doc and seccion_id = p_seccion and materia_id = p_materia
    returning id into v_id;
    -- Sin sesiones se puede borrar del todo.
    delete from public.asignaciones a where a.id = v_id
       and not exists (select 1 from public.asistencia_sesiones s where s.asignacion_id = a.id);
  end if;
  return v_id;
end $$;

-- Las materias del docente; con p_todas = true, todas las del colegio (solo admin y auxiliares).
create or replace function private.mis_asignaciones(p_todas boolean default false)
returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
               lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
               apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if coalesce(p_todas, false) and not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'Solo el administrador y los auxiliares ven la asistencia de todo el colegio.' using errcode = '42501';
  end if;
  return query
    select a.id, s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0), m.id, m.codigo, m.nombre,
           pe.lecciones_semana, a.grupo_dividido,
           (select count(*)::int from public.asignacion_estudiantes ae where ae.asignacion_id = a.id),
           (select count(*)::int from public.matriculas mt where mt.seccion_id = s.id and mt.vigente),
           (select count(*)::int from public.asistencia_sesiones x where x.asignacion_id = a.id and x.eliminado_en is null),
           (select count(*)::int from public.asistencia_sesiones x where x.asignacion_id = a.id and x.eliminado_en is null and x.estado <> 'cerrada'),
           (select max(x.fecha) from public.asistencia_sesiones x where x.asignacion_id = a.id and x.eliminado_en is null),
           -- materias de apoyo de esta materia en la sección (plan del nivel o asignadas), con su docente
           coalesce((select string_agg(ap.nombre || coalesce(' ' || pa.lecciones_semana || '/sem', '')
                                       || coalesce(' · ' || (select string_agg(d.nombre_completo, ', ') from public.asignaciones a2
                                                              join public.docentes d on d.id = a2.docente_id
                                                             where a2.seccion_id = s.id and a2.materia_id = ap.id and a2.activa), ''), '; ')
                       from public.materias ap
                       left join public.plan_estudios pa on pa.materia_id = ap.id and pa.nivel_id = s.nivel_id
                      where ap.materia_principal_id = m.id
                        and (pa.id is not null or exists (select 1 from public.asignaciones a3 where a3.seccion_id = s.id and a3.materia_id = ap.id and a3.activa))), ''),
           m.materia_principal_id is not null,
           private.periodo_del_colegio(a.institucion_id),
           coalesce(dd.nombre_completo, ''),
           a.docente_id = v_doc
      from public.asignaciones a
      left join public.docentes dd on dd.id = a.docente_id
      join public.secciones s on s.id = a.seccion_id
      join public.materias m on m.id = a.materia_id
      left join public.niveles n on n.id = s.nivel_id
      left join public.plan_estudios pe on pe.nivel_id = s.nivel_id and pe.materia_id = m.id
     where a.institucion_id = v_inst and a.activa and s.estado = 'active'
       and (a.docente_id = v_doc or coalesce(p_todas, false))
     order by coalesce(n.orden, 0), s.nombre, m.nombre, dd.nombre_completo;
end $$;

-- Grupo dividido (p. ej. Artes Industriales / Vida Cotidiana): el docente elige sus estudiantes.
create or replace function private.definir_grupo(p_asignacion uuid, p_estudiantes uuid[])
returns int
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_sec uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select a.seccion_id into v_sec from public.asignaciones a where a.id = p_asignacion and a.docente_id = v_doc and a.activa;
  if v_sec is null then raise exception 'No encontré esa materia entre las tuyas.' using errcode = 'P0002'; end if;
  delete from public.asignacion_estudiantes where asignacion_id = p_asignacion;
  insert into public.asignacion_estudiantes (institucion_id, asignacion_id, estudiante_id)
  select v_inst, p_asignacion, m.estudiante_id
    from public.matriculas m
   where m.seccion_id = v_sec and m.vigente and m.estudiante_id = any (coalesce(p_estudiantes, '{}'))
  on conflict do nothing;
  get diagnostics n = row_count;
  update public.asignaciones set grupo_dividido = n > 0 where id = p_asignacion;
  return n;
end $$;

-- Período de trabajo del colegio (I o II), como «current_period» del Registro: las sesiones nuevas quedan en ese
-- período. Lo cambian el administrador o los auxiliares; los docentes no.
create or replace function private.cambiar_periodo(p_periodo int)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'El período lo cambian el administrador o los auxiliares.' using errcode = '42501';
  end if;
  if p_periodo is null or p_periodo not in (1, 2) then
    raise exception 'El período debe ser I o II.' using errcode = 'P0001';
  end if;
  insert into public.asistencia_ajustes (institucion_id, periodo_actual, cambiado_por, cambiado_en)
  values (v_inst, p_periodo, v_doc, now())
  on conflict (institucion_id) do update set periodo_actual = excluded.periodo_actual, cambiado_por = excluded.cambiado_por, cambiado_en = now();
end $$;

create or replace function private.abrir_sesion(p_asignacion uuid, p_fecha date, p_bloque int, p_cantidad int)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; a record; v_id uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select * into a from public.asignaciones where id = p_asignacion and docente_id = v_doc and activa;
  if a.id is null then raise exception 'No encontré esa materia entre las tuyas.' using errcode = 'P0002'; end if;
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

-- Sesión que el docente puede editar (o el admin), bloqueada para el cambio.
create or replace function private.sesion_editable(p_sesion uuid)
returns public.asistencia_sesiones
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean; s public.asistencia_sesiones;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  select * into s from public.asistencia_sesiones where id = p_sesion and institucion_id = v_inst and eliminado_en is null for update;
  if s.id is null then raise exception 'No encontré esa sesión.' using errcode = 'P0002'; end if;
  if s.docente_id is distinct from v_doc and not v_admin then
    raise exception 'Solo el docente que pasó lista (o el administrador) puede cambiar esta sesión.' using errcode = '42501';
  end if;
  return s;
end $$;

-- p = [{"estudiante_id": uuid, "lecciones": ["P","T","AI",...], "minutos": [null,10,...]}]
-- Cada lista trae el estado de cada lección (P = presente). Solo cambia lo que es distinto.
create or replace function private.guardar_asistencia(p_sesion uuid, p jsonb)
returns int
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones; v_doc uuid; it jsonb; v_est uuid; i int; v_estado text; v_min int; cambios int := 0; n int;
begin
  s := private.sesion_editable(p_sesion);
  select x.docente_id into v_doc from private.docente_actual() x;
  if s.estado = 'cerrada' then raise exception 'La sesión ya está cerrada: reábrela para cambiar la asistencia.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p) <> 'array' then raise exception 'Formato de asistencia inválido.' using errcode = 'P0001'; end if;
  for it in select * from jsonb_array_elements(p) loop
    v_est := (it->>'estudiante_id')::uuid;
    perform 1 from public.asistencia_lista l where l.sesion_id = s.id and l.estudiante_id = v_est;
    if not found then raise exception 'Un estudiante no está en la lista de esta sesión.' using errcode = 'P0001'; end if;
    if jsonb_array_length(coalesce(it->'lecciones', '[]')) <> s.cantidad_lecciones then
      raise exception 'Cada estudiante debe traer % lección(es).', s.cantidad_lecciones using errcode = 'P0001';
    end if;
    for i in 1 .. s.cantidad_lecciones loop
      v_estado := upper(coalesce(it->'lecciones'->>(i - 1), 'P'));
      if v_estado not in ('P', 'T', 'AI', 'J', 'E', 'PN') then
        raise exception 'Estado de asistencia desconocido: %', v_estado using errcode = 'P0001';
      end if;
      v_min := nullif(it->'minutos'->>(i - 1), '')::int;
      if v_estado = 'P' then
        delete from public.asistencia_excepciones where sesion_id = s.id and estudiante_id = v_est and numero_leccion = i;
      else
        insert into public.asistencia_excepciones (institucion_id, sesion_id, estudiante_id, numero_leccion, estado, minutos_retraso, creado_por)
        values (s.institucion_id, s.id, v_est, i, v_estado, case when v_estado = 'T' then v_min end, v_doc)
        on conflict (sesion_id, estudiante_id, numero_leccion) do update
          set estado = excluded.estado, minutos_retraso = excluded.minutos_retraso
          where public.asistencia_excepciones.estado is distinct from excluded.estado
             or public.asistencia_excepciones.minutos_retraso is distinct from excluded.minutos_retraso;
      end if;
      get diagnostics n = row_count; cambios := cambios + n;
    end loop;
  end loop;
  return cambios;
end $$;

create or replace function private.cambiar_lecciones(p_sesion uuid, p_cantidad int)
returns void
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones;
begin
  s := private.sesion_editable(p_sesion);
  if s.estado = 'cerrada' then raise exception 'La sesión ya está cerrada: reábrela primero.' using errcode = 'P0001'; end if;
  if p_cantidad is null or p_cantidad not between 1 and 12 then
    raise exception 'La cantidad de lecciones debe estar entre 1 y 12.' using errcode = 'P0001';
  end if;
  update public.asistencia_sesiones set cantidad_lecciones = p_cantidad where id = s.id;
end $$;

-- Un estudiante ausente en TODAS las lecciones de una sesión (AI o E).
create or replace function private.ausente_en(p_sesion uuid, p_estudiante uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.asistencia_excepciones e
           where e.sesion_id = p_sesion and e.estudiante_id = p_estudiante and e.estado in ('AI', 'E'))
       = (select s.cantidad_lecciones from public.asistencia_sesiones s where s.id = p_sesion)
$$;

-- Revisa la racha de 3 sesiones seguidas ausente (misma sección y materia) que termina en esta sesión
-- y crea la boleta ATO (indicador 7) o agrega la alerta. Devuelve cuántas boletas se crearon y cuántas alertas se agregaron.
create or replace function private.revisar_ato_sesion(p_sesion uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s record; l record; v_prev uuid[]; v_fechas date[]; v_bol uuid; v_accion text; v_texto text; v_dest uuid;
  v_guia uuid; v_nombre text; v_sec text; v_mat text; creadas int := 0; agregadas int := 0;
  c_umbral constant int := 3;
begin
  select ses.*, sec.nombre as seccion, sec.docente_guia_id, fam.nombre as materia, fam.id as familia_id
    into s
    from public.asistencia_sesiones ses
    join public.secciones sec on sec.id = ses.seccion_id
    join public.materias m on m.id = ses.materia_id
    join public.materias fam on fam.id = coalesce(m.materia_principal_id, m.id)
   where ses.id = p_sesion;
  if s.estado <> 'cerrada' then return jsonb_build_object('creadas', 0, 'agregadas', 0); end if;

  for l in select al.estudiante_id from public.asistencia_lista al where al.sesion_id = p_sesion loop
    continue when not private.ausente_en(p_sesion, l.estudiante_id);
    continue when exists (select 1 from public.asistencia_ato_disparos d where d.sesion_id = p_sesion and d.estudiante_id = l.estudiante_id);

    -- Las sesiones cerradas de esa sección y materia donde el estudiante estaba en la lista, hasta esta, de la más reciente hacia atrás.
    select array_agg(x.id order by x.fecha desc, coalesce(x.bloque_inicio, 0) desc, x.creado_en desc),
           array_agg(x.fecha order by x.fecha desc, coalesce(x.bloque_inicio, 0) desc, x.creado_en desc)
      into v_prev, v_fechas
      from (select ses.id, ses.fecha, ses.bloque_inicio, ses.creado_en
              from public.asistencia_sesiones ses
              join public.asistencia_lista al on al.sesion_id = ses.id and al.estudiante_id = l.estudiante_id
             where ses.seccion_id = s.seccion_id and private.materia_familia(ses.materia_id) = s.familia_id
               and ses.estado = 'cerrada' and ses.eliminado_en is null
               and (ses.fecha, coalesce(ses.bloque_inicio, 0), ses.creado_en) <= (s.fecha, coalesce(s.bloque_inicio, 0), s.creado_en)
             order by ses.fecha desc, coalesce(ses.bloque_inicio, 0) desc, ses.creado_en desc
             limit c_umbral) x;
    continue when coalesce(array_length(v_prev, 1), 0) < c_umbral;
    continue when v_prev[1] <> p_sesion;
    continue when not (private.ausente_en(v_prev[2], l.estudiante_id) and private.ausente_en(v_prev[3], l.estudiante_id));

    select e.nombre_completo into v_nombre from public.estudiantes e where e.id = l.estudiante_id;
    v_fechas := (select array_agg(f order by f) from unnest(v_fechas) f);

    select b.id into v_bol from public.boletas b
     where b.estudiante_id = l.estudiante_id and b.institucion_id = s.institucion_id
       and b.estado in ('Activada', 'En proceso', 'En espera')
     order by b.creado_en desc limit 1;

    if v_bol is null then
      insert into public.boletas (institucion_id, estudiante_id, seccion_id, fecha_registro, estado, fecha_activacion, creado_por, observaciones)
      values (s.institucion_id, l.estudiante_id, s.seccion_id, private.hoy_cr(), 'Activada', private.hoy_cr(), s.confirmada_por,
              left(format('Creada automáticamente por el registro de asistencia: %s ausencias seguidas en %s (%s).',
                          c_umbral, s.materia, array_to_string(v_fechas, ', ')), 3000))
      returning id into v_bol;
      insert into public.boleta_alertas (boleta_id, codigo) values (v_bol, 7);
      v_accion := 'creada'; creadas := creadas + 1;
    elsif not exists (select 1 from public.boleta_alertas ba where ba.boleta_id = v_bol and ba.codigo = 7) then
      insert into public.boleta_alertas (boleta_id, codigo) values (v_bol, 7);
      update public.boletas set observaciones = left(observaciones || case when observaciones = '' then '' else E'\n' end ||
               format('Alerta 7 agregada por el registro de asistencia: %s ausencias seguidas en %s (%s).', c_umbral, s.materia, array_to_string(v_fechas, ', ')), 3000),
             actualizado_en = now()
       where id = v_bol;
      v_accion := 'alerta_agregada'; agregadas := agregadas + 1;
    else
      v_accion := 'ya_tenia';
    end if;

    insert into public.asistencia_ato_disparos (institucion_id, sesion_id, estudiante_id, boleta_id, accion, fechas)
    values (s.institucion_id, p_sesion, l.estudiante_id, v_bol, v_accion, v_fechas);

    if v_accion <> 'ya_tenia' then
      v_texto := left(format('%s (%s): %s ausencias seguidas en %s (%s). %s',
                     v_nombre, s.seccion, c_umbral, s.materia, array_to_string(v_fechas, ', '),
                     case v_accion when 'creada' then 'Se activó la boleta ATO con el indicador 7 «Ausentismo recurrente».'
                                   else 'Se agregó el indicador 7 «Ausentismo recurrente» a su boleta abierta.' end), 600);
      for v_dest in
        select distinct d from unnest(array[s.docente_guia_id, s.confirmada_por]) d where d is not null
        union
        select ds.docente_id from public.docente_seccion ds where ds.seccion_id = s.seccion_id and ds.rol = 'guia'
        union   -- docente encargado de la materia principal (p. ej. Matemática cuando la ausencia fue en FAE)
        select a.docente_id from public.asignaciones a where a.seccion_id = s.seccion_id and a.materia_id = s.familia_id and a.activa
      loop
        insert into public.asistencia_avisos (institucion_id, docente_id, estudiante_id, boleta_id, sesion_id, tipo, texto)
        values (s.institucion_id, v_dest, l.estudiante_id, v_bol, p_sesion,
                case v_accion when 'creada' then 'ato_creada' else 'ato_alerta_agregada' end, v_texto);
      end loop;
    end if;
  end loop;
  return jsonb_build_object('creadas', creadas, 'agregadas', agregadas);
end $$;

create or replace function private.cerrar_sesion(p_sesion uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones; v_doc uuid;
begin
  s := private.sesion_editable(p_sesion);
  select x.docente_id into v_doc from private.docente_actual() x;
  if s.estado = 'cerrada' then raise exception 'La sesión ya estaba cerrada.' using errcode = 'P0001'; end if;
  update public.asistencia_sesiones
     set estado = 'cerrada', confirmada_en = now(), confirmada_por = v_doc
   where id = s.id;
  return private.revisar_ato_sesion(s.id);
end $$;

-- Reabrir: el docente dentro de 72 horas desde que la cerró; el administrador siempre. Motivo obligatorio.
create or replace function private.reabrir_sesion(p_sesion uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones; v_doc uuid; v_admin boolean;
  c_plazo constant interval := interval '72 hours';
begin
  s := private.sesion_editable(p_sesion);
  select x.docente_id, x.es_admin into v_doc, v_admin from private.docente_actual() x;
  if s.estado <> 'cerrada' then raise exception 'La sesión no está cerrada.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Escribe el motivo para reabrir la sesión.' using errcode = 'P0001';
  end if;
  if not v_admin and s.confirmada_en < now() - c_plazo then
    raise exception 'Pasaron más de 72 horas desde que cerraste la sesión: pídele al administrador que la reabra.' using errcode = '42501';
  end if;
  perform set_config('asistencia.motivo', trim(p_motivo), true);
  update public.asistencia_sesiones
     set estado = 'reabierta', reabierta_en = now(), reabierta_por = v_doc, motivo_reapertura = left(trim(p_motivo), 500)
   where id = s.id;
  perform set_config('asistencia.motivo', '', true);
end $$;

-- Justificación OFICIAL (AI → J en la base) aunque la sesión esté cerrada: solo auxiliares y administrador.
create or replace function private.justificar_ausencia(p_sesion uuid, p_estudiante uuid, p_motivo text)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean; s public.asistencia_sesiones; n int;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  select * into s from public.asistencia_sesiones where id = p_sesion and institucion_id = v_inst and eliminado_en is null for update;
  if s.id is null then raise exception 'No encontré esa sesión.' using errcode = 'P0002'; end if;
  if not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'La justificación oficial la hacen los auxiliares o el administrador. Como docente puedes justificar en tu registro propio.' using errcode = '42501';
  end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 5 then
    raise exception 'Escribe el motivo de la justificación.' using errcode = 'P0001';
  end if;
  perform set_config('asistencia.permitir_cerrada', 'si', true);
  perform set_config('asistencia.accion', 'justificar', true);
  perform set_config('asistencia.motivo', trim(p_motivo), true);
  update public.asistencia_excepciones
     set estado = 'J', nota = left(trim(p_motivo), 300)
   where sesion_id = p_sesion and estudiante_id = p_estudiante and estado = 'AI';
  get diagnostics n = row_count;
  perform set_config('asistencia.permitir_cerrada', '', true);
  perform set_config('asistencia.accion', '', true);
  perform set_config('asistencia.motivo', '', true);
  if n = 0 then raise exception 'Ese estudiante no tiene ausencias injustificadas en esta sesión.' using errcode = 'P0001'; end if;
  return n;
end $$;

-- Justificación del DOCENTE en su registro propio: no cambia la base oficial ni el ATO. p_quitar = true la quita.
create or replace function private.justificar_en_mi_registro(p_sesion uuid, p_estudiante uuid, p_motivo text, p_quitar boolean default false)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; s public.asistencia_sesiones; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select * into s from public.asistencia_sesiones where id = p_sesion and institucion_id = v_inst and eliminado_en is null;
  if s.id is null then raise exception 'No encontré esa sesión.' using errcode = 'P0002'; end if;
  if s.docente_id is distinct from v_doc then
    raise exception 'Solo puedes justificar en tu registro tus propias sesiones.' using errcode = '42501';
  end if;
  if coalesce(p_quitar, false) then
    delete from public.asistencia_justif_docente where sesion_id = p_sesion and estudiante_id = p_estudiante;
    get diagnostics n = row_count;
    return n;
  end if;
  if char_length(trim(coalesce(p_motivo, ''))) < 3 then
    raise exception 'Escribe el motivo de la justificación.' using errcode = 'P0001';
  end if;
  select count(*) into n from public.asistencia_excepciones e
   where e.sesion_id = p_sesion and e.estudiante_id = p_estudiante and e.estado = 'AI';
  if n = 0 then raise exception 'Ese estudiante no tiene ausencias injustificadas en esta sesión.' using errcode = 'P0001'; end if;
  insert into public.asistencia_justif_docente (institucion_id, sesion_id, estudiante_id, docente_id, motivo)
  values (v_inst, p_sesion, p_estudiante, v_doc, left(trim(p_motivo), 300))
  on conflict (sesion_id, estudiante_id) do update set motivo = excluded.motivo, creado_en = now();
  return n;
end $$;

-- Eliminar una sesión abierta por error (nunca una cerrada): queda marcada, no se borra.
create or replace function private.eliminar_sesion(p_sesion uuid, p_motivo text)
returns void
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones;
begin
  s := private.sesion_editable(p_sesion);
  if s.estado <> 'abierta' or s.confirmada_en is not null then
    raise exception 'Solo se elimina una sesión que nunca se cerró.' using errcode = 'P0001';
  end if;
  perform set_config('asistencia.motivo', coalesce(trim(p_motivo), ''), true);
  update public.asistencia_sesiones set eliminado_en = now() where id = s.id;
  perform set_config('asistencia.motivo', '', true);
end $$;

-- Agregar a la lista un estudiante que llegó después (matriculado en la sección).
create or replace function private.agregar_a_sesion(p_sesion uuid, p_estudiante uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare s public.asistencia_sesiones;
begin
  s := private.sesion_editable(p_sesion);
  if s.estado = 'cerrada' then raise exception 'La sesión ya está cerrada: reábrela primero.' using errcode = 'P0001'; end if;
  perform 1 from public.matriculas m where m.estudiante_id = p_estudiante and m.seccion_id = s.seccion_id and m.vigente;
  if not found then raise exception 'Ese estudiante no está matriculado en la sección.' using errcode = 'P0001'; end if;
  perform set_config('asistencia.motivo', 'Ingresó con la sesión abierta', true);
  insert into public.asistencia_lista (institucion_id, sesion_id, estudiante_id, agregado_manual)
  values (s.institucion_id, s.id, p_estudiante, true) on conflict do nothing;
  perform set_config('asistencia.motivo', '', true);
end $$;

-- Detalle de una sesión para la pantalla: datos, lista con el estado de cada lección y estudiantes que faltan en la lista.
create or replace function private.detalle_sesion(p_sesion uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_admin boolean; r jsonb;
begin
  select x.docente_id, x.es_admin into v_doc, v_admin from private.docente_actual() x;
  if not private.puedo_ver_sesion(p_sesion) then raise exception 'No encontré esa sesión.' using errcode = 'P0002'; end if;
  select jsonb_build_object(
    'id', s.id, 'fecha', s.fecha, 'bloque_inicio', s.bloque_inicio, 'cantidad_lecciones', s.cantidad_lecciones, 'periodo', s.periodo,
    'estado', s.estado, 'confirmada_en', s.confirmada_en, 'motivo_reapertura', s.motivo_reapertura,
    'seccion', sec.nombre, 'seccion_id', sec.id, 'materia', m.nombre, 'docente', d.nombre_completo,
    'es_apoyo', m.materia_principal_id is not null,
    'materia_principal', (select pr.nombre from public.materias pr where pr.id = m.materia_principal_id),
    'puedo_editar', (s.docente_id = v_doc or v_admin),
    'puedo_justificar', (v_admin or private.soy_auxiliar_de(s.institucion_id)),
    'puedo_justificar_propio', (s.docente_id = v_doc),
    'puedo_reabrir', (s.estado = 'cerrada' and (v_admin or (s.docente_id = v_doc and s.confirmada_en >= now() - interval '72 hours'))),
    'estudiantes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'nombre', e.nombre_completo, 'apellido1', e.apellido1, 'agregado', l.agregado_manual,
               'justif_propia', (select jd.motivo from public.asistencia_justif_docente jd where jd.sesion_id = s.id and jd.estudiante_id = e.id),
               'lecciones', (select jsonb_agg(coalesce(x.estado, 'P') order by g)
                               from generate_series(1, s.cantidad_lecciones) g
                               left join public.asistencia_excepciones x on x.sesion_id = s.id and x.estudiante_id = e.id and x.numero_leccion = g),
               'minutos', (select jsonb_agg(x.minutos_retraso order by g)
                             from generate_series(1, s.cantidad_lecciones) g
                             left join public.asistencia_excepciones x on x.sesion_id = s.id and x.estudiante_id = e.id and x.numero_leccion = g))
             order by e.apellido1, e.apellido2, e.nombre)
        from public.asistencia_lista l join public.estudiantes e on e.id = l.estudiante_id
       where l.sesion_id = s.id), '[]'::jsonb),
    'fuera_de_lista', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'nombre', e.nombre_completo) order by e.apellido1, e.nombre)
        from public.matriculas mt join public.estudiantes e on e.id = mt.estudiante_id
       where mt.seccion_id = s.seccion_id and mt.vigente
         and not exists (select 1 from public.asistencia_lista l where l.sesion_id = s.id and l.estudiante_id = e.id)), '[]'::jsonb),
    'boletas_automaticas', coalesce((
      select jsonb_agg(jsonb_build_object('estudiante', e.nombre_completo, 'accion', ad.accion, 'fechas', ad.fechas))
        from public.asistencia_ato_disparos ad join public.estudiantes e on e.id = ad.estudiante_id
       where ad.sesion_id = s.id and ad.accion <> 'ya_tenia'), '[]'::jsonb)
  ) into r
  from public.asistencia_sesiones s
  join public.secciones sec on sec.id = s.seccion_id
  join public.materias m on m.id = s.materia_id
  left join public.docentes d on d.id = s.docente_id
  where s.id = p_sesion;
  return r;
end $$;

-- Sesiones de una asignación (más recientes primero) con cuántos ausentes hubo.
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
     where s.asignacion_id = p_asignacion and s.eliminado_en is null
     order by s.fecha desc, coalesce(s.bloque_inicio, 0) desc, s.creado_en desc
     limit 400;
end $$;

-- Sesiones cerradas seguidas (las más recientes) en que el estudiante faltó a todas las lecciones.
-- Cuenta la familia de la materia en la sección (Matemática + FAE es una sola racha).
create or replace function private.racha_ausente(p_asignacion uuid, p_estudiante uuid)
returns int
language plpgsql stable security definer set search_path = '' as $$
declare r record; n int := 0; a record;
begin
  select x.seccion_id, private.materia_familia(x.materia_id) as fam into a from public.asignaciones x where x.id = p_asignacion;
  for r in select s.id from public.asistencia_sesiones s
             join public.asistencia_lista l on l.sesion_id = s.id and l.estudiante_id = p_estudiante
            where s.seccion_id = a.seccion_id and private.materia_familia(s.materia_id) = a.fam
              and s.estado = 'cerrada' and s.eliminado_en is null
            order by s.fecha desc, coalesce(s.bloque_inicio, 0) desc, s.creado_en desc loop
    exit when not private.ausente_en(r.id, p_estudiante);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Resumen REAC por estudiante (solo sesiones confirmadas; del período p_periodo, o de todo el año si es null).
-- ausentismo y nota = OFICIALES (base). ausentismo_docente y nota_docente = con las justificaciones del registro
-- propio del docente de la materia (justificadas_propias), que no cambian la base.
-- Materia principal (Matemática): suma sus sesiones y las de sus materias de apoyo (FAE) en la sección, las dé quien las dé.
-- Materia de apoyo (FAE): solo las sesiones de esa materia en la sección.
-- PN (presente, no trabajó) cuenta como presente; sin_trabajar = lecciones con PN (las ve el docente encargado).
-- Nota: igual que el Registro Académico (calcAttendanceScoreREAC): ausentismo (AI+E) ≥ 11,11 % → 4; si no → 5.
create or replace function private.resumen_asistencia(p_asignacion uuid, p_periodo int default null)
returns table (estudiante_id uuid, nombre text, lecciones int, presentes int, tardias int, ai int, justificadas int, escapadas int,
               sin_trabajar int, lecciones_apoyo int, ausentismo numeric, nota int, racha int,
               justificadas_propias int, ausentismo_docente numeric, nota_docente int)
language plpgsql stable security definer set search_path = '' as $$
declare a record;
begin
  perform private.docente_actual();
  if not private.puedo_ver_asignacion(p_asignacion) then raise exception 'No encontré esa materia.' using errcode = 'P0002'; end if;
  select x.seccion_id, x.materia_id, x.docente_id, private.es_apoyo(x.materia_id) as apoyo into a from public.asignaciones x where x.id = p_asignacion;
  return query
    with ses as (
      select s.id, s.cantidad_lecciones, private.es_apoyo(s.materia_id) as de_apoyo from public.asistencia_sesiones s
       where s.seccion_id = a.seccion_id and s.estado = 'cerrada' and s.eliminado_en is null
         and (case when a.apoyo then s.materia_id = a.materia_id else private.materia_familia(s.materia_id) = a.materia_id end)
         and (p_periodo is null or s.periodo = p_periodo)),
    tot as (
      select l.estudiante_id, sum(ses.cantidad_lecciones)::int as lec,
             coalesce(sum(ses.cantidad_lecciones) filter (where ses.de_apoyo), 0)::int as lec_apoyo
        from ses join public.asistencia_lista l on l.sesion_id = ses.id group by l.estudiante_id),
    por as (
      select l.estudiante_id,
             count(x.id) filter (where x.estado = 'T')::int as t, count(x.id) filter (where x.estado = 'AI')::int as ai,
             count(x.id) filter (where x.estado = 'J')::int as j, count(x.id) filter (where x.estado = 'E')::int as e,
             count(x.id) filter (where x.estado = 'PN')::int as pn,
             -- AI que el docente de esta materia justificó en su registro propio (no cambia la base oficial)
             count(x.id) filter (where x.estado = 'AI' and exists (
               select 1 from public.asistencia_justif_docente jd
                where jd.sesion_id = ses.id and jd.estudiante_id = l.estudiante_id and jd.docente_id = a.docente_id))::int as jp
        from ses join public.asistencia_lista l on l.sesion_id = ses.id
        left join public.asistencia_excepciones x on x.sesion_id = ses.id and x.estudiante_id = l.estudiante_id
       group by l.estudiante_id)
    select st.id, st.nombre_completo, tot.lec, (tot.lec - por.t - por.ai - por.j - por.e),
           por.t, por.ai, por.j, por.e, por.pn, tot.lec_apoyo,
           round(100.0 * (por.ai + por.e) / nullif(tot.lec, 0), 2),
           case when tot.lec > 0 and 100.0 * (por.ai + por.e) / tot.lec >= 11.11 then 4 else 5 end,
           private.racha_ausente(p_asignacion, st.id),
           por.jp,
           round(100.0 * (por.ai - por.jp + por.e) / nullif(tot.lec, 0), 2),
           case when tot.lec > 0 and 100.0 * (por.ai - por.jp + por.e) / tot.lec >= 11.11 then 4 else 5 end
      from tot join por on por.estudiante_id = tot.estudiante_id
      join public.estudiantes st on st.id = tot.estudiante_id
     order by st.apellido1, st.apellido2, st.nombre;
end $$;

create or replace function private.mis_avisos()
returns table (id uuid, tipo text, texto text, creado_en timestamptz, leido boolean, boleta_id uuid, estudiante_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid;
begin
  select x.docente_id into v_doc from private.docente_actual() x;
  return query
    select a.id, a.tipo, a.texto, a.creado_en, a.leido_en is not null, a.boleta_id, a.estudiante_id
      from public.asistencia_avisos a
     where a.docente_id = v_doc
     order by (a.leido_en is not null), a.creado_en desc
     limit 100;
end $$;

create or replace function private.marcar_avisos_leidos(p_ids uuid[])
returns int
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; n int;
begin
  select x.docente_id into v_doc from private.docente_actual() x;
  update public.asistencia_avisos set leido_en = now()
   where docente_id = v_doc and leido_en is null and (p_ids is null or id = any (p_ids));
  get diagnostics n = row_count;
  return n;
end $$;

-- ============ Respaldo completo: ahora incluye el catálogo y la asistencia ============

create or replace function private.respaldo_completo()
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_txt text;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.puedo_respaldar(v_inst) then
    raise exception 'No tienes permiso para la bitácora y el respaldo. Pídeselo al administrador.' using errcode = '42501';
  end if;
  v_txt := jsonb_build_object(
    'formato', 'respaldo-boletas-ato',
    'version', '1.0',
    'generado_en', to_char(now() at time zone 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS'),
    'zona_horaria', 'America/Costa_Rica',
    'generado_por', (select jsonb_build_object('id_externo', d.id_externo, 'nombre', d.nombre_completo) from public.docentes d where d.id = v_doc),
    'nota', 'Copia de todas las tablas del colegio en Supabase. Contiene datos personales de estudiantes y docentes: guardar en un lugar protegido.',
    'tablas', jsonb_build_object(
      'instituciones',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.instituciones t where t.id = v_inst),
      'anios_lectivos',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.anios_lectivos t where t.institucion_id = v_inst),
      'niveles',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.niveles t where t.institucion_id = v_inst),
      'docentes',           (select coalesce(jsonb_agg(to_jsonb(t) - 'auth_user_id' order by t.apellido1, t.nombre), '[]') from public.docentes t where t.institucion_id = v_inst),
      'secciones',          (select coalesce(jsonb_agg(to_jsonb(t) order by t.nombre), '[]') from public.secciones t where t.institucion_id = v_inst),
      'docente_seccion',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.docente_seccion t join public.secciones s on s.id = t.seccion_id where s.institucion_id = v_inst),
      'estudiantes',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.apellido1, t.apellido2, t.nombre), '[]') from public.estudiantes t where t.institucion_id = v_inst),
      'matriculas',         (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.matriculas t where t.institucion_id = v_inst),
      'boletas',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.boletas t where t.institucion_id = v_inst),
      'boleta_alertas',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.boleta_alertas t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'plan_acciones',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.plan_acciones t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'contactos_familia',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.contactos_familia t join public.boletas b on b.id = t.boleta_id where b.institucion_id = v_inst),
      'bitacoras_ato',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.mes, t.generado_en), '[]') from public.bitacoras_ato t where t.institucion_id = v_inst),
      'materias',           (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.materias t where t.institucion_id = v_inst),
      'plan_estudios',      (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.plan_estudios t where t.institucion_id = v_inst),
      'bloques_horario',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.numero), '[]') from public.bloques_horario t where t.institucion_id = v_inst),
      'asignaciones',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asignaciones t where t.institucion_id = v_inst),
      'asignacion_estudiantes', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asignacion_estudiantes t where t.institucion_id = v_inst),
      'asistencia_sesiones',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.fecha, t.creado_en), '[]') from public.asistencia_sesiones t where t.institucion_id = v_inst),
      'asistencia_lista',       (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_lista t where t.institucion_id = v_inst),
      'asistencia_excepciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_excepciones t where t.institucion_id = v_inst),
      'asistencia_historial',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.cambiado_en), '[]') from public.asistencia_historial t where t.institucion_id = v_inst),
      'asistencia_avisos',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_avisos t where t.institucion_id = v_inst),
      'asistencia_ato_disparos',(select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_ato_disparos t where t.institucion_id = v_inst),
      'asistencia_ajustes',     (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.asistencia_ajustes t where t.institucion_id = v_inst),
      'asistencia_justif_docente', (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.asistencia_justif_docente t where t.institucion_id = v_inst),
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;

-- ============ Permisos de las funciones privadas ============

revoke all on function
  private.restaurando(), private.hoy_cr(), private.soy_guia_de(uuid), private.puedo_ver_asignacion(uuid), private.puedo_ver_sesion(uuid),
  private.materia_familia(uuid), private.es_apoyo(uuid), private.soy_auxiliar_de(uuid), private.periodo_del_colegio(uuid),
  private.asistencia_exc_antes(), private.asistencia_exc_despues(), private.asistencia_sesion_antes(), private.asistencia_sesion_despues(),
  private.asistencia_lista_despues(), private.importar_catalogo(jsonb, boolean), private.materias_de_seccion(uuid),
  private.asignar_materia(uuid, uuid, boolean), private.mis_asignaciones(boolean), private.definir_grupo(uuid, uuid[]),
  private.abrir_sesion(uuid, date, int, int), private.sesion_editable(uuid), private.guardar_asistencia(uuid, jsonb),
  private.cambiar_lecciones(uuid, int), private.ausente_en(uuid, uuid), private.revisar_ato_sesion(uuid), private.cerrar_sesion(uuid),
  private.reabrir_sesion(uuid, text), private.justificar_ausencia(uuid, uuid, text), private.justificar_en_mi_registro(uuid, uuid, text, boolean), private.eliminar_sesion(uuid, text),
  private.agregar_a_sesion(uuid, uuid), private.detalle_sesion(uuid), private.sesiones_de(uuid), private.resumen_asistencia(uuid, int), private.racha_ausente(uuid, uuid), private.cambiar_periodo(int),
  private.mis_avisos(), private.marcar_avisos_leidos(uuid[])
from public, anon;
grant execute on function
  private.restaurando(), private.hoy_cr(), private.soy_guia_de(uuid), private.puedo_ver_asignacion(uuid), private.puedo_ver_sesion(uuid),
  private.materia_familia(uuid), private.es_apoyo(uuid), private.soy_auxiliar_de(uuid), private.periodo_del_colegio(uuid),
  private.importar_catalogo(jsonb, boolean), private.materias_de_seccion(uuid),
  private.asignar_materia(uuid, uuid, boolean), private.mis_asignaciones(boolean), private.definir_grupo(uuid, uuid[]),
  private.abrir_sesion(uuid, date, int, int), private.sesion_editable(uuid), private.guardar_asistencia(uuid, jsonb),
  private.cambiar_lecciones(uuid, int), private.ausente_en(uuid, uuid), private.revisar_ato_sesion(uuid), private.cerrar_sesion(uuid),
  private.reabrir_sesion(uuid, text), private.justificar_ausencia(uuid, uuid, text), private.justificar_en_mi_registro(uuid, uuid, text, boolean), private.eliminar_sesion(uuid, text),
  private.agregar_a_sesion(uuid, uuid), private.detalle_sesion(uuid), private.sesiones_de(uuid), private.resumen_asistencia(uuid, int), private.racha_ausente(uuid, uuid), private.cambiar_periodo(int),
  private.mis_avisos(), private.marcar_avisos_leidos(uuid[])
to authenticated;

-- ============ Funciones públicas (las llama la app; security invoker → la lógica privada revisa permisos) ============

create or replace function public.importar_catalogo(p jsonb, p_aplicar boolean) returns jsonb
  language sql security invoker set search_path = '' as $$ select private.importar_catalogo(p, p_aplicar) $$;
create or replace function public.materias_de_seccion(p_seccion uuid)
  returns table (materia_id uuid, codigo text, nombre text, lecciones_semana int, grupo text, en_plan boolean, mia boolean, otros text)
  language sql stable security invoker set search_path = '' as $$ select * from private.materias_de_seccion(p_seccion) $$;
create or replace function public.asignar_materia(p_seccion uuid, p_materia uuid, p_asignar boolean) returns uuid
  language sql security invoker set search_path = '' as $$ select private.asignar_materia(p_seccion, p_materia, p_asignar) $$;
create or replace function public.mis_asignaciones(p_todas boolean default false)
  returns table (id uuid, seccion_id uuid, seccion text, nivel text, nivel_orden int, materia_id uuid, materia_codigo text, materia text,
                 lecciones_semana int, grupo_dividido boolean, en_grupo int, estudiantes int, sesiones int, abiertas int, ultima date,
                 apoyos text, es_apoyo boolean, periodo_actual int, docente text, mia boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.mis_asignaciones(p_todas) $$;
create or replace function public.definir_grupo(p_asignacion uuid, p_estudiantes uuid[]) returns int
  language sql security invoker set search_path = '' as $$ select private.definir_grupo(p_asignacion, p_estudiantes) $$;
create or replace function public.abrir_sesion(p_asignacion uuid, p_fecha date, p_bloque int, p_cantidad int) returns uuid
  language sql security invoker set search_path = '' as $$ select private.abrir_sesion(p_asignacion, p_fecha, p_bloque, p_cantidad) $$;
create or replace function public.guardar_asistencia(p_sesion uuid, p jsonb) returns int
  language sql security invoker set search_path = '' as $$ select private.guardar_asistencia(p_sesion, p) $$;
create or replace function public.cambiar_lecciones(p_sesion uuid, p_cantidad int) returns void
  language sql security invoker set search_path = '' as $$ select private.cambiar_lecciones(p_sesion, p_cantidad) $$;
create or replace function public.cerrar_sesion(p_sesion uuid) returns jsonb
  language sql security invoker set search_path = '' as $$ select private.cerrar_sesion(p_sesion) $$;
create or replace function public.reabrir_sesion(p_sesion uuid, p_motivo text) returns void
  language sql security invoker set search_path = '' as $$ select private.reabrir_sesion(p_sesion, p_motivo) $$;
create or replace function public.justificar_ausencia(p_sesion uuid, p_estudiante uuid, p_motivo text) returns int
  language sql security invoker set search_path = '' as $$ select private.justificar_ausencia(p_sesion, p_estudiante, p_motivo) $$;
create or replace function public.justificar_en_mi_registro(p_sesion uuid, p_estudiante uuid, p_motivo text, p_quitar boolean default false) returns int
  language sql security invoker set search_path = '' as $$ select private.justificar_en_mi_registro(p_sesion, p_estudiante, p_motivo, p_quitar) $$;
create or replace function public.eliminar_sesion(p_sesion uuid, p_motivo text) returns void
  language sql security invoker set search_path = '' as $$ select private.eliminar_sesion(p_sesion, p_motivo) $$;
create or replace function public.agregar_a_sesion(p_sesion uuid, p_estudiante uuid) returns void
  language sql security invoker set search_path = '' as $$ select private.agregar_a_sesion(p_sesion, p_estudiante) $$;
create or replace function public.detalle_sesion(p_sesion uuid) returns jsonb
  language sql stable security invoker set search_path = '' as $$ select private.detalle_sesion(p_sesion) $$;
create or replace function public.sesiones_de(p_asignacion uuid)
  returns table (id uuid, fecha date, bloque_inicio int, cantidad_lecciones int, estado text, estudiantes int, ausentes int, tardias int, periodo int)
  language sql stable security invoker set search_path = '' as $$ select * from private.sesiones_de(p_asignacion) $$;
create or replace function public.resumen_asistencia(p_asignacion uuid, p_periodo int default null)
  returns table (estudiante_id uuid, nombre text, lecciones int, presentes int, tardias int, ai int, justificadas int, escapadas int,
                 sin_trabajar int, lecciones_apoyo int, ausentismo numeric, nota int, racha int,
                 justificadas_propias int, ausentismo_docente numeric, nota_docente int)
  language sql stable security invoker set search_path = '' as $$ select * from private.resumen_asistencia(p_asignacion, p_periodo) $$;
create or replace function public.cambiar_periodo(p_periodo int) returns void
  language sql security invoker set search_path = '' as $$ select private.cambiar_periodo(p_periodo) $$;
create or replace function public.mis_avisos()
  returns table (id uuid, tipo text, texto text, creado_en timestamptz, leido boolean, boleta_id uuid, estudiante_id uuid)
  language sql stable security invoker set search_path = '' as $$ select * from private.mis_avisos() $$;
create or replace function public.marcar_avisos_leidos(p_ids uuid[]) returns int
  language sql security invoker set search_path = '' as $$ select private.marcar_avisos_leidos(p_ids) $$;

revoke all on function
  public.importar_catalogo(jsonb, boolean), public.materias_de_seccion(uuid), public.asignar_materia(uuid, uuid, boolean),
  public.mis_asignaciones(boolean), public.definir_grupo(uuid, uuid[]), public.abrir_sesion(uuid, date, int, int),
  public.guardar_asistencia(uuid, jsonb), public.cambiar_lecciones(uuid, int), public.cerrar_sesion(uuid),
  public.reabrir_sesion(uuid, text), public.justificar_ausencia(uuid, uuid, text), public.justificar_en_mi_registro(uuid, uuid, text, boolean), public.eliminar_sesion(uuid, text),
  public.agregar_a_sesion(uuid, uuid), public.detalle_sesion(uuid), public.sesiones_de(uuid), public.resumen_asistencia(uuid, int), public.cambiar_periodo(int),
  public.mis_avisos(), public.marcar_avisos_leidos(uuid[])
from public, anon;
grant execute on function
  public.importar_catalogo(jsonb, boolean), public.materias_de_seccion(uuid), public.asignar_materia(uuid, uuid, boolean),
  public.mis_asignaciones(boolean), public.definir_grupo(uuid, uuid[]), public.abrir_sesion(uuid, date, int, int),
  public.guardar_asistencia(uuid, jsonb), public.cambiar_lecciones(uuid, int), public.cerrar_sesion(uuid),
  public.reabrir_sesion(uuid, text), public.justificar_ausencia(uuid, uuid, text), public.justificar_en_mi_registro(uuid, uuid, text, boolean), public.eliminar_sesion(uuid, text),
  public.agregar_a_sesion(uuid, uuid), public.detalle_sesion(uuid), public.sesiones_de(uuid), public.resumen_asistencia(uuid, int), public.cambiar_periodo(int),
  public.mis_avisos(), public.marcar_avisos_leidos(uuid[])
to authenticated;

-- ============ RLS: solo lectura (la escritura va por las funciones) ============

alter table public.materias enable row level security;
alter table public.plan_estudios enable row level security;
alter table public.bloques_horario enable row level security;
alter table public.asignaciones enable row level security;
alter table public.asignacion_estudiantes enable row level security;
alter table public.asistencia_sesiones enable row level security;
alter table public.asistencia_lista enable row level security;
alter table public.asistencia_excepciones enable row level security;
alter table public.asistencia_historial enable row level security;
alter table public.asistencia_avisos enable row level security;
alter table public.asistencia_ato_disparos enable row level security;
alter table public.asistencia_ajustes enable row level security;
alter table public.asistencia_justif_docente enable row level security;

create policy "materias del colegio" on public.materias for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "plan del colegio" on public.plan_estudios for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "bloques del colegio" on public.bloques_horario for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "asignaciones visibles" on public.asignaciones for select to authenticated
  using ((select private.puedo_ver_asignacion(id)));
create policy "grupos visibles" on public.asignacion_estudiantes for select to authenticated
  using ((select private.puedo_ver_asignacion(asignacion_id)));
create policy "sesiones visibles" on public.asistencia_sesiones for select to authenticated
  using ((select private.puedo_ver_sesion(id)));
create policy "lista visible" on public.asistencia_lista for select to authenticated
  using ((select private.puedo_ver_sesion(sesion_id)));
create policy "excepciones visibles" on public.asistencia_excepciones for select to authenticated
  using ((select private.puedo_ver_sesion(sesion_id)));
create policy "historial visible" on public.asistencia_historial for select to authenticated
  using ((select private.puedo_ver_sesion(sesion_id)));
create policy "mis avisos" on public.asistencia_avisos for select to authenticated
  using (docente_id = (select private.mi_docente_id()) or (select private.soy_admin_de(institucion_id)));
create policy "justificaciones propias" on public.asistencia_justif_docente for select to authenticated
  using (docente_id = (select private.mi_docente_id()) or (select private.soy_admin_de(institucion_id)));
create policy "ajustes del colegio" on public.asistencia_ajustes for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "disparos visibles" on public.asistencia_ato_disparos for select to authenticated
  using ((select private.puedo_ver_sesion(sesion_id)));

revoke all on public.materias, public.plan_estudios, public.bloques_horario, public.asignaciones, public.asignacion_estudiantes,
  public.asistencia_sesiones, public.asistencia_lista, public.asistencia_excepciones, public.asistencia_historial,
  public.asistencia_avisos, public.asistencia_ato_disparos, public.asistencia_ajustes, public.asistencia_justif_docente from anon, authenticated;
grant select on public.materias, public.plan_estudios, public.bloques_horario, public.asignaciones, public.asignacion_estudiantes,
  public.asistencia_sesiones, public.asistencia_lista, public.asistencia_excepciones, public.asistencia_historial,
  public.asistencia_avisos, public.asistencia_ato_disparos, public.asistencia_ajustes, public.asistencia_justif_docente to authenticated;
