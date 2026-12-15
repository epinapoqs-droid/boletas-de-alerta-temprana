-- Encargados (padres de familia) con cuenta y buzón interno (2026-12-15).
--
-- Decisiones del usuario (registro-web/PLAN-ENCARGADOS-Y-BUZON.md, sección 0):
--   1. El encargado entra con su CÉDULA (formato oficial: solo dígitos, sin guiones ni espacios, con ceros)
--      y contraseña. Por dentro la cuenta de Supabase usa un correo interno: <cédula>@familia.boletas-ato.invalid
--      (dominio reservado, nunca recibe correo). Queda abierto un correo real opcional para avisos (correo_avisos).
--   2. Crean y administran las cuentas: el administrador o los docentes auxiliares.
--   3. Contraseña inicial: el patrón de los docentes (nombre + inicial del primer apellido + 3 números al azar).
--   4. Buzón: el padre SOLO LEE y, por cada mensaje del docente, puede enviar 1 respuesta; no inicia
--      conversaciones. La regla se puede cambiar: buzon_ajustes.respuestas_por_mensaje (0 = solo lectura).
--   5. Los mensajes los ven SOLO el docente que escribió y el padre (ni guía ni administrador por RLS).
--   6. El padre ve su ausentismo OFICIAL (sin P roja, sin justificaciones del registro propio del docente,
--      sin boletas ATO).
--   7. Una sola cuenta por estudiante (encargado principal); si hay dos padres, comparten la cuenta.
--      Un mismo encargado puede tener varios estudiantes (hermanos).
--
-- Escritura solo por funciones (security definer, esquema private) que revisan permisos; tablas de solo
-- lectura con RLS. Todas las tablas tienen institucion_id (respaldo y restauración).

-- ============ Encargados ============

create table public.encargados (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  cedula text not null check (cedula ~ '^[0-9]{9,12}$'),
  nombre text not null check (char_length(nombre) between 1 and 80),
  apellido1 text not null default '' check (char_length(apellido1) <= 80),
  apellido2 text not null default '' check (char_length(apellido2) <= 80),
  nombre_completo text not null default '',
  telefono text not null default '' check (char_length(telefono) <= 40),
  correo_avisos text check (correo_avisos is null or (char_length(correo_avisos) <= 200 and correo_avisos ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  correo_login text not null unique,                 -- <cédula>@familia.boletas-ato.invalid
  auth_user_id uuid unique references auth.users(id) on delete set null,
  estado text not null default 'active' check (estado in ('active', 'inactive')),
  creado_por uuid references public.docentes(id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (institucion_id, cedula)
);

create table public.encargado_estudiante (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  encargado_id uuid not null references public.encargados(id) on delete cascade,
  estudiante_id uuid not null references public.estudiantes(id) on delete cascade,
  parentesco text not null default 'otro' check (parentesco in ('madre', 'padre', 'tutor legal', 'otro')),
  puede_ver_asistencia boolean not null default true,
  desde date not null default ((now() at time zone 'America/Costa_Rica')::date),
  hasta date,                                         -- cerrado = ya no es su encargado (no se borra)
  creado_por uuid references public.docentes(id) on delete set null,
  creado_en timestamptz not null default now()
);
-- Un encargado vigente por estudiante (decisión 7).
create unique index encargado_vigente_por_estudiante on public.encargado_estudiante (estudiante_id) where hasta is null;
create index on public.encargado_estudiante (encargado_id);

-- ============ Buzón ============

create table public.buzon_ajustes (
  institucion_id uuid primary key references public.instituciones(id) on delete restrict,
  respuestas_por_mensaje int not null default 1 check (respuestas_por_mensaje between 0 and 5),
  max_caracteres int not null default 2000 check (max_caracteres between 200 and 5000),
  cambiado_por uuid references public.docentes(id) on delete set null,
  cambiado_en timestamptz not null default now()
);

create table public.buzon_hilos (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  encargado_id uuid not null references public.encargados(id) on delete restrict,
  docente_id uuid references public.docentes(id) on delete set null,     -- quien escribe (solo él y el padre lo ven)
  asunto text not null check (char_length(asunto) between 1 and 150),
  creado_en timestamptz not null default now(),
  ultimo_mensaje_en timestamptz not null default now()
);
create index on public.buzon_hilos (docente_id, ultimo_mensaje_en desc);
create index on public.buzon_hilos (encargado_id, ultimo_mensaje_en desc);
create index on public.buzon_hilos (estudiante_id);

create table public.buzon_mensajes (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  hilo_id uuid not null references public.buzon_hilos(id) on delete restrict,
  autor_tipo text not null check (autor_tipo in ('docente', 'encargado')),
  autor_docente_id uuid references public.docentes(id) on delete set null,
  autor_encargado_id uuid references public.encargados(id) on delete set null,
  responde_a uuid references public.buzon_mensajes(id) on delete restrict,
  cuerpo text not null check (char_length(cuerpo) between 1 and 5000),
  creado_en timestamptz not null default now(),
  leido_en timestamptz,
  check ((autor_tipo = 'docente' and autor_encargado_id is null) or (autor_tipo = 'encargado' and autor_docente_id is null))
);
create index on public.buzon_mensajes (hilo_id, creado_en);
create index on public.buzon_mensajes (responde_a);
create index on public.buzon_mensajes (autor_docente_id);
create index on public.buzon_mensajes (autor_encargado_id);

-- ============ Funciones auxiliares ============

create or replace function private.mi_encargado_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select e.id from public.encargados e
  where e.auth_user_id = (select auth.uid()) and e.estado = 'active'
  limit 1
$$;

-- Administra encargados: el administrador o un auxiliar de ese colegio.
create or replace function private.gestiono_encargados(p_institucion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.soy_admin_de(p_institucion) or private.soy_auxiliar_de(p_institucion)
$$;

-- Correo interno de la cuenta: <cédula>@familia.boletas-ato.invalid (nunca recibe correo).
create or replace function private.correo_familia(p_cedula text)
returns text language sql immutable set search_path = '' as $$
  select p_cedula || '@familia.boletas-ato.invalid'
$$;

-- El encargado vigente del estudiante, con permiso de ver asistencia.
create or replace function private.encargado_vigente(p_estudiante uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select ee.encargado_id from public.encargado_estudiante ee
  join public.encargados e on e.id = ee.encargado_id and e.estado = 'active'
  where ee.estudiante_id = p_estudiante and ee.hasta is null
  limit 1
$$;

-- ¿El encargado que llama puede ver a este estudiante?
create or replace function private.es_mi_estudiante(p_estudiante uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.encargado_estudiante ee
    where ee.estudiante_id = p_estudiante and ee.hasta is null and ee.puede_ver_asistencia
      and ee.encargado_id = private.mi_encargado_id())
$$;

-- Vincula la cuenta de Auth con el encargado cuando se crea el usuario (por el correo interno).
create or replace function private.vincular_encargado()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.encargados set auth_user_id = new.id
   where lower(correo_login) = lower(new.email) and auth_user_id is null;
  return new;
end $$;

create trigger al_crear_usuario_vincular_encargado
  after insert on auth.users
  for each row execute function private.vincular_encargado();

-- ============ Administración de encargados (admin y auxiliares) ============

-- Lista de estudiantes del colegio con su encargado vigente (o los datos de texto del estudiante para crearlo).
create or replace function private.encargados_del_colegio()
returns table (estudiante_id uuid, estudiante text, seccion text, nivel_orden int,
               encargado_id uuid, cedula text, encargado text, parentesco text, telefono text, correo_avisos text,
               tiene_cuenta boolean, estado text, hermanos int,
               texto_nombre text, texto_telefono text, texto_correo text)
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.docente_actual() x;
  if not private.gestiono_encargados(v_inst) then
    raise exception 'Solo el administrador y los auxiliares administran encargados.' using errcode = '42501';
  end if;
  return query
    select st.id, st.nombre_completo, coalesce(sec.nombre, ''), coalesce(n.orden, 0),
           e.id, e.cedula, e.nombre_completo, ee.parentesco, e.telefono, e.correo_avisos,
           e.auth_user_id is not null, e.estado,
           (select count(*)::int from public.encargado_estudiante e2 where e2.encargado_id = e.id and e2.hasta is null),
           st.encargado_nombre, st.encargado_telefono, st.encargado_correo
      from public.estudiantes st
      left join public.matriculas m on m.estudiante_id = st.id and m.vigente
      left join public.secciones sec on sec.id = m.seccion_id
      left join public.niveles n on n.id = sec.nivel_id
      left join public.encargado_estudiante ee on ee.estudiante_id = st.id and ee.hasta is null
      left join public.encargados e on e.id = ee.encargado_id
     where st.institucion_id = v_inst and st.estado = 'active'
     order by coalesce(n.orden, 0), sec.nombre, st.apellido1, st.apellido2, st.nombre;
end $$;

-- Crea o actualiza al encargado (por cédula) y lo deja como encargado vigente del estudiante.
-- p = {cedula, nombre, apellido1, apellido2, telefono, correo_avisos, parentesco, estudiante_id}
create or replace function private.guardar_encargado(p jsonb)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_ced text; v_enc uuid; v_est uuid; v_actual uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.gestiono_encargados(v_inst) then
    raise exception 'Solo el administrador y los auxiliares administran encargados.' using errcode = '42501';
  end if;
  v_ced := coalesce(p->>'cedula', '');
  if v_ced !~ '^[0-9]{9,12}$' then
    raise exception 'La cédula debe ir en formato oficial: solo números, sin guiones ni espacios (9 a 12 dígitos, con los ceros).' using errcode = 'P0001';
  end if;
  if char_length(trim(coalesce(p->>'nombre', ''))) = 0 then
    raise exception 'Falta el nombre del encargado.' using errcode = 'P0001';
  end if;
  v_est := nullif(p->>'estudiante_id', '')::uuid;
  if v_est is not null then
    perform 1 from public.estudiantes st where st.id = v_est and st.institucion_id = v_inst;
    if not found then raise exception 'No encontré ese estudiante en tu colegio.' using errcode = 'P0002'; end if;
  end if;

  insert into public.encargados (institucion_id, cedula, nombre, apellido1, apellido2, nombre_completo, telefono, correo_avisos, correo_login, creado_por)
  values (v_inst, v_ced, trim(p->>'nombre'), trim(coalesce(p->>'apellido1', '')), trim(coalesce(p->>'apellido2', '')),
          trim(concat_ws(' ', trim(p->>'nombre'), nullif(trim(coalesce(p->>'apellido1', '')), ''), nullif(trim(coalesce(p->>'apellido2', '')), ''))),
          trim(coalesce(p->>'telefono', '')), nullif(trim(coalesce(p->>'correo_avisos', '')), ''), private.correo_familia(v_ced), v_doc)
  on conflict (institucion_id, cedula) do update set
    nombre = excluded.nombre, apellido1 = excluded.apellido1, apellido2 = excluded.apellido2,
    nombre_completo = excluded.nombre_completo, telefono = excluded.telefono, correo_avisos = excluded.correo_avisos
  returning id into v_enc;

  if v_est is not null then
    select ee.encargado_id into v_actual from public.encargado_estudiante ee where ee.estudiante_id = v_est and ee.hasta is null;
    if v_actual is distinct from v_enc then
      -- Cambio de encargado: el anterior queda cerrado (no se borra).
      update public.encargado_estudiante set hasta = private.hoy_cr() where estudiante_id = v_est and hasta is null;
      insert into public.encargado_estudiante (institucion_id, encargado_id, estudiante_id, parentesco, creado_por)
      values (v_inst, v_enc, v_est, coalesce(nullif(p->>'parentesco', ''), 'otro'), v_doc);
    else
      update public.encargado_estudiante set parentesco = coalesce(nullif(p->>'parentesco', ''), parentesco)
       where estudiante_id = v_est and hasta is null;
    end if;
  end if;
  return v_enc;
end $$;

-- Quita el encargado vigente de un estudiante (queda cerrado en el historial del vínculo).
create or replace function private.quitar_encargado(p_estudiante uuid)
returns int
language plpgsql security definer set search_path = '' as $$
declare v_inst uuid; n int;
begin
  select x.institucion_id into v_inst from private.docente_actual() x;
  if not private.gestiono_encargados(v_inst) then
    raise exception 'Solo el administrador y los auxiliares administran encargados.' using errcode = '42501';
  end if;
  update public.encargado_estudiante set hasta = private.hoy_cr()
   where estudiante_id = p_estudiante and hasta is null and institucion_id = v_inst;
  get diagnostics n = row_count;
  return n;
end $$;

-- Activa o desactiva la cuenta del encargado (desactivado: no ve nada aunque entre).
create or replace function private.estado_encargado(p_encargado uuid, p_activo boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.docente_actual() x;
  if not private.gestiono_encargados(v_inst) then
    raise exception 'Solo el administrador y los auxiliares administran encargados.' using errcode = '42501';
  end if;
  update public.encargados set estado = case when p_activo then 'active' else 'inactive' end
   where id = p_encargado and institucion_id = v_inst;
  if not found then raise exception 'No encontré ese encargado.' using errcode = 'P0002'; end if;
end $$;

-- Regla del buzón (solo el administrador).
create or replace function private.cambiar_ajustes_buzon(p_respuestas int)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if not v_admin then raise exception 'Solo el administrador cambia la regla del buzón.' using errcode = '42501'; end if;
  if p_respuestas is null or p_respuestas not between 0 and 5 then
    raise exception 'Las respuestas por mensaje van de 0 a 5.' using errcode = 'P0001';
  end if;
  insert into public.buzon_ajustes (institucion_id, respuestas_por_mensaje, cambiado_por, cambiado_en)
  values (v_inst, p_respuestas, v_doc, now())
  on conflict (institucion_id) do update set respuestas_por_mensaje = excluded.respuestas_por_mensaje,
    cambiado_por = excluded.cambiado_por, cambiado_en = now();
end $$;

-- ============ Portal de la familia (solo lectura) ============

-- Quién soy y mis estudiantes.
create or replace function private.familia_yo()
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_enc uuid; r jsonb;
begin
  v_enc := private.mi_encargado_id();
  if v_enc is null then
    raise exception 'Tu cédula no está registrada como encargado o la cuenta está desactivada. Habla con el colegio.' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'nombre', e.nombre_completo, 'colegio', i.nombre,
    'periodo_actual', private.periodo_del_colegio(e.institucion_id),
    'respuestas_por_mensaje', coalesce((select b.respuestas_por_mensaje from public.buzon_ajustes b where b.institucion_id = e.institucion_id), 1),
    'estudiantes', coalesce((
      select jsonb_agg(jsonb_build_object('id', st.id, 'nombre', st.nombre_completo, 'seccion', coalesce(sec.nombre, ''))
                       order by st.apellido1, st.nombre)
        from public.encargado_estudiante ee
        join public.estudiantes st on st.id = ee.estudiante_id
        left join public.matriculas m on m.estudiante_id = st.id and m.vigente
        left join public.secciones sec on sec.id = m.seccion_id
       where ee.encargado_id = e.id and ee.hasta is null and ee.puede_ver_asistencia), '[]'::jsonb))
    into r
    from public.encargados e join public.instituciones i on i.id = e.institucion_id
   where e.id = v_enc;
  return r;
end $$;

-- Ausentismo OFICIAL por materia (Matemática incluye FAE), solo sesiones confirmadas. Sin P roja.
-- Presentes como en el resumen del docente: sin tardías (van aparte); la P roja cuenta como presente.
create or replace function private.familia_asistencia(p_estudiante uuid, p_periodo int default null)
returns table (materia text, lecciones int, presentes int, tardias int, ausencias_injustificadas int, justificadas int,
               escapadas int, ausentismo numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.es_mi_estudiante(p_estudiante) then
    raise exception 'No tienes acceso a ese estudiante.' using errcode = '42501';
  end if;
  return query
    with ses as (
      select s.id, s.cantidad_lecciones, private.materia_familia(s.materia_id) as fam
        from public.asistencia_sesiones s
        join public.asistencia_lista l on l.sesion_id = s.id and l.estudiante_id = p_estudiante
       where s.estado = 'cerrada' and s.eliminado_en is null and (p_periodo is null or s.periodo = p_periodo)),
    agg as (
      select ses.fam, sum(ses.cantidad_lecciones)::int as lec,
             coalesce(sum((select count(*) from public.asistencia_excepciones x where x.sesion_id = ses.id and x.estudiante_id = p_estudiante and x.estado = 'T')), 0)::int as t,
             coalesce(sum((select count(*) from public.asistencia_excepciones x where x.sesion_id = ses.id and x.estudiante_id = p_estudiante and x.estado = 'AI')), 0)::int as ai,
             coalesce(sum((select count(*) from public.asistencia_excepciones x where x.sesion_id = ses.id and x.estudiante_id = p_estudiante and x.estado = 'J')), 0)::int as j,
             coalesce(sum((select count(*) from public.asistencia_excepciones x where x.sesion_id = ses.id and x.estudiante_id = p_estudiante and x.estado = 'E')), 0)::int as e
        from ses group by ses.fam)
    select m.nombre, agg.lec, agg.lec - agg.t - agg.ai - agg.j - agg.e, agg.t, agg.ai, agg.j, agg.e,
           round(100.0 * (agg.ai + agg.e) / nullif(agg.lec, 0), 2)
      from agg join public.materias m on m.id = agg.fam
     order by m.nombre;
end $$;

-- Fechas con ausencias, tardías o justificaciones (oficiales), por materia.
create or replace function private.familia_ausencias(p_estudiante uuid, p_periodo int default null)
returns table (fecha date, materia text, lecciones int, tardias int, ausencias_injustificadas int, justificadas int, escapadas int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.es_mi_estudiante(p_estudiante) then
    raise exception 'No tienes acceso a ese estudiante.' using errcode = '42501';
  end if;
  return query
    select s.fecha, m.nombre, s.cantidad_lecciones,
           count(*) filter (where x.estado = 'T')::int, count(*) filter (where x.estado = 'AI')::int,
           count(*) filter (where x.estado = 'J')::int, count(*) filter (where x.estado = 'E')::int
      from public.asistencia_sesiones s
      join public.asistencia_excepciones x on x.sesion_id = s.id and x.estudiante_id = p_estudiante and x.estado in ('T', 'AI', 'J', 'E')
      join public.materias m on m.id = private.materia_familia(s.materia_id)
     where s.estado = 'cerrada' and s.eliminado_en is null and (p_periodo is null or s.periodo = p_periodo)
     group by s.id, s.fecha, m.nombre, s.cantidad_lecciones
     order by s.fecha desc, m.nombre
     limit 500;
end $$;

-- ============ Buzón ============

-- Encargado vigente de un estudiante, para el docente que lo atiende (solo nombre: nada más).
create or replace function private.encargado_de(p_estudiante uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_enc uuid;
begin
  perform private.docente_actual();
  if not private.puedo_ver_estudiante(p_estudiante) then
    raise exception 'No tienes acceso a ese estudiante.' using errcode = '42501';
  end if;
  v_enc := private.encargado_vigente(p_estudiante);
  if v_enc is null then return null; end if;
  return (select jsonb_build_object('nombre', e.nombre_completo, 'tiene_cuenta', e.auth_user_id is not null,
                                    'parentesco', (select ee.parentesco from public.encargado_estudiante ee where ee.estudiante_id = p_estudiante and ee.hasta is null))
            from public.encargados e where e.id = v_enc);
end $$;

-- El docente escribe al encargado vigente del estudiante (hilo nuevo, o sigue uno suyo).
create or replace function private.buzon_escribir(p_estudiante uuid, p_asunto text, p_cuerpo text, p_hilo uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_enc uuid; v_hilo uuid; v_max int; v_id uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  v_max := coalesce((select b.max_caracteres from public.buzon_ajustes b where b.institucion_id = v_inst), 2000);
  if char_length(trim(coalesce(p_cuerpo, ''))) = 0 then raise exception 'Escribe el mensaje.' using errcode = 'P0001'; end if;
  if char_length(p_cuerpo) > v_max then raise exception 'El mensaje pasa de % caracteres.', v_max using errcode = 'P0001'; end if;
  select count(*) into n from public.buzon_mensajes m
   where m.autor_docente_id = v_doc and m.creado_en > now() - interval '1 hour';
  if n >= 30 then raise exception 'Llegaste al máximo de 30 mensajes por hora. Intenta más tarde.' using errcode = 'P0001'; end if;

  if p_hilo is not null then
    select h.id, h.encargado_id into v_hilo, v_enc from public.buzon_hilos h where h.id = p_hilo and h.docente_id = v_doc;
    if v_hilo is null then raise exception 'No encontré esa conversación.' using errcode = 'P0002'; end if;
  else
    if not private.puedo_ver_estudiante(p_estudiante) then
      raise exception 'Solo puedes escribir a encargados de estudiantes de tus secciones.' using errcode = '42501';
    end if;
    v_enc := private.encargado_vigente(p_estudiante);
    if v_enc is null then raise exception 'Ese estudiante no tiene encargado registrado con cuenta.' using errcode = 'P0001'; end if;
    if char_length(trim(coalesce(p_asunto, ''))) = 0 then raise exception 'Escribe el asunto.' using errcode = 'P0001'; end if;
    insert into public.buzon_hilos (institucion_id, estudiante_id, encargado_id, docente_id, asunto)
    values (v_inst, p_estudiante, v_enc, v_doc, left(trim(p_asunto), 150))
    returning id into v_hilo;
  end if;
  insert into public.buzon_mensajes (institucion_id, hilo_id, autor_tipo, autor_docente_id, cuerpo)
  values (v_inst, v_hilo, 'docente', v_doc, trim(p_cuerpo))
  returning id into v_id;
  update public.buzon_hilos set ultimo_mensaje_en = now() where id = v_hilo;
  return v_hilo;
end $$;

-- El encargado responde: por cada mensaje del docente puede enviar N respuestas (buzon_ajustes, por defecto 1).
create or replace function private.buzon_responder(p_hilo uuid, p_cuerpo text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_enc uuid; h record; v_ult uuid; v_ult_en timestamptz; v_lim int; v_max int; n int; v_id uuid;
begin
  v_enc := private.mi_encargado_id();
  if v_enc is null then raise exception 'Tu cuenta de encargado no está activa.' using errcode = '42501'; end if;
  select * into h from public.buzon_hilos where id = p_hilo and encargado_id = v_enc;
  if h.id is null then raise exception 'No encontré esa conversación.' using errcode = 'P0002'; end if;
  select b.respuestas_por_mensaje, b.max_caracteres into v_lim, v_max from public.buzon_ajustes b where b.institucion_id = h.institucion_id;
  v_lim := coalesce(v_lim, 1); v_max := coalesce(v_max, 2000);
  if v_lim = 0 then raise exception 'El buzón es solo de lectura: para responder, comunícate con el docente.' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(p_cuerpo, ''))) = 0 then raise exception 'Escribe la respuesta.' using errcode = 'P0001'; end if;
  if char_length(p_cuerpo) > v_max then raise exception 'La respuesta pasa de % caracteres.', v_max using errcode = 'P0001'; end if;
  select m.id, m.creado_en into v_ult, v_ult_en from public.buzon_mensajes m
   where m.hilo_id = p_hilo and m.autor_tipo = 'docente' order by m.creado_en desc limit 1;
  if v_ult is null then raise exception 'Todavía no hay mensajes del docente.' using errcode = 'P0001'; end if;
  select count(*) into n from public.buzon_mensajes m
   where m.hilo_id = p_hilo and m.autor_tipo = 'encargado' and m.creado_en >= v_ult_en;
  if n >= v_lim then
    raise exception 'Ya respondiste a este mensaje. Para seguir, comunícate con el docente.' using errcode = 'P0001';
  end if;
  insert into public.buzon_mensajes (institucion_id, hilo_id, autor_tipo, autor_encargado_id, responde_a, cuerpo)
  values (h.institucion_id, p_hilo, 'encargado', v_enc, v_ult, trim(p_cuerpo))
  returning id into v_id;
  update public.buzon_hilos set ultimo_mensaje_en = now() where id = p_hilo;
  return v_id;
end $$;

-- Mis conversaciones (docente o encargado), con no leídos y si el encargado todavía puede responder.
create or replace function private.buzon_mis_hilos()
returns table (id uuid, asunto text, estudiante text, con text, ultimo_mensaje_en timestamptz, no_leidos int, puede_responder boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid := private.mi_docente_id(); v_enc uuid := private.mi_encargado_id(); v_lim int;
begin
  if v_doc is null and v_enc is null then raise exception 'No tienes buzón.' using errcode = '42501'; end if;
  if v_enc is not null then
    select b.respuestas_por_mensaje into v_lim from public.buzon_ajustes b
      join public.encargados e on e.institucion_id = b.institucion_id where e.id = v_enc;
    v_lim := coalesce(v_lim, 1);
  end if;
  return query
    select h.id, h.asunto, st.nombre_completo,
           case when v_enc is not null then coalesce(d.nombre_completo, 'Docente') else coalesce(e.nombre_completo, 'Encargado') end,
           h.ultimo_mensaje_en,
           (select count(*)::int from public.buzon_mensajes m where m.hilo_id = h.id and m.leido_en is null
              and m.autor_tipo = case when v_enc is not null then 'docente' else 'encargado' end),
           case when v_enc is null then false else
             v_lim > 0 and (select count(*) from public.buzon_mensajes m where m.hilo_id = h.id and m.autor_tipo = 'encargado'
                              and m.creado_en >= (select max(m2.creado_en) from public.buzon_mensajes m2 where m2.hilo_id = h.id and m2.autor_tipo = 'docente')) < v_lim end
      from public.buzon_hilos h
      join public.estudiantes st on st.id = h.estudiante_id
      left join public.docentes d on d.id = h.docente_id
      left join public.encargados e on e.id = h.encargado_id
     where (v_doc is not null and h.docente_id = v_doc) or (v_enc is not null and h.encargado_id = v_enc)
     order by h.ultimo_mensaje_en desc
     limit 300;
end $$;

-- Mensajes de una conversación; marca como leídos los del otro lado.
create or replace function private.buzon_hilo(p_hilo uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid := private.mi_docente_id(); v_enc uuid := private.mi_encargado_id(); h record; r jsonb;
begin
  select * into h from public.buzon_hilos
   where id = p_hilo and ((v_doc is not null and docente_id = v_doc) or (v_enc is not null and encargado_id = v_enc));
  if h.id is null then raise exception 'No encontré esa conversación.' using errcode = 'P0002'; end if;
  update public.buzon_mensajes set leido_en = now()
   where hilo_id = p_hilo and leido_en is null and autor_tipo = case when v_enc is not null then 'docente' else 'encargado' end;
  select jsonb_build_object(
    'id', h.id, 'asunto', h.asunto,
    'estudiante', (select st.nombre_completo from public.estudiantes st where st.id = h.estudiante_id),
    'docente', (select d.nombre_completo from public.docentes d where d.id = h.docente_id),
    'encargado', (select e.nombre_completo from public.encargados e where e.id = h.encargado_id),
    'mensajes', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'autor_tipo', m.autor_tipo, 'cuerpo', m.cuerpo,
                                                              'creado_en', m.creado_en, 'leido_en', m.leido_en) order by m.creado_en)
                            from public.buzon_mensajes m where m.hilo_id = h.id), '[]'::jsonb))
    into r;
  return r;
end $$;

create or replace function private.buzon_no_leidos()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.buzon_mensajes m join public.buzon_hilos h on h.id = m.hilo_id
   where m.leido_en is null and (
     (h.docente_id = private.mi_docente_id() and m.autor_tipo = 'encargado')
     or (h.encargado_id = private.mi_encargado_id() and m.autor_tipo = 'docente'))
$$;

-- ============ Respaldo completo: agrega encargados y buzón ============
-- (Se redefine completa: la versión anterior está en 20261215153723_asistencia_y_ato_automatico.sql.)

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
    'nota', 'Copia de todas las tablas del colegio en Supabase. Contiene datos personales de estudiantes, docentes y familias (incluidos los mensajes del buzón): guardar en un lugar protegido.',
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
      'encargados',             (select coalesce(jsonb_agg(to_jsonb(t) - 'auth_user_id' order by t.cedula), '[]') from public.encargados t where t.institucion_id = v_inst),
      'encargado_estudiante',   (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.encargado_estudiante t where t.institucion_id = v_inst),
      'buzon_ajustes',          (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.buzon_ajustes t where t.institucion_id = v_inst),
      'buzon_hilos',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.buzon_hilos t where t.institucion_id = v_inst),
      'buzon_mensajes',         (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.buzon_mensajes t where t.institucion_id = v_inst),
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;

-- ============ Permisos de funciones ============

revoke all on function
  private.mi_encargado_id(), private.gestiono_encargados(uuid), private.correo_familia(text), private.encargado_vigente(uuid),
  private.es_mi_estudiante(uuid), private.vincular_encargado(), private.encargados_del_colegio(), private.guardar_encargado(jsonb),
  private.quitar_encargado(uuid), private.estado_encargado(uuid, boolean), private.cambiar_ajustes_buzon(int),
  private.familia_yo(), private.familia_asistencia(uuid, int), private.familia_ausencias(uuid, int), private.encargado_de(uuid),
  private.buzon_escribir(uuid, text, text, uuid), private.buzon_responder(uuid, text), private.buzon_mis_hilos(),
  private.buzon_hilo(uuid), private.buzon_no_leidos()
from public, anon;
grant execute on function
  private.mi_encargado_id(), private.gestiono_encargados(uuid), private.correo_familia(text), private.encargado_vigente(uuid),
  private.es_mi_estudiante(uuid), private.encargados_del_colegio(), private.guardar_encargado(jsonb),
  private.quitar_encargado(uuid), private.estado_encargado(uuid, boolean), private.cambiar_ajustes_buzon(int),
  private.familia_yo(), private.familia_asistencia(uuid, int), private.familia_ausencias(uuid, int), private.encargado_de(uuid),
  private.buzon_escribir(uuid, text, text, uuid), private.buzon_responder(uuid, text), private.buzon_mis_hilos(),
  private.buzon_hilo(uuid), private.buzon_no_leidos()
to authenticated;

create or replace function public.encargados_del_colegio()
  returns table (estudiante_id uuid, estudiante text, seccion text, nivel_orden int,
                 encargado_id uuid, cedula text, encargado text, parentesco text, telefono text, correo_avisos text,
                 tiene_cuenta boolean, estado text, hermanos int, texto_nombre text, texto_telefono text, texto_correo text)
  language sql stable security invoker set search_path = '' as $$ select * from private.encargados_del_colegio() $$;
create or replace function public.guardar_encargado(p jsonb) returns uuid
  language sql security invoker set search_path = '' as $$ select private.guardar_encargado(p) $$;
create or replace function public.quitar_encargado(p_estudiante uuid) returns int
  language sql security invoker set search_path = '' as $$ select private.quitar_encargado(p_estudiante) $$;
create or replace function public.estado_encargado(p_encargado uuid, p_activo boolean) returns void
  language sql security invoker set search_path = '' as $$ select private.estado_encargado(p_encargado, p_activo) $$;
create or replace function public.cambiar_ajustes_buzon(p_respuestas int) returns void
  language sql security invoker set search_path = '' as $$ select private.cambiar_ajustes_buzon(p_respuestas) $$;
create or replace function public.familia_yo() returns jsonb
  language sql stable security invoker set search_path = '' as $$ select private.familia_yo() $$;
create or replace function public.familia_asistencia(p_estudiante uuid, p_periodo int default null)
  returns table (materia text, lecciones int, presentes int, tardias int, ausencias_injustificadas int, justificadas int, escapadas int, ausentismo numeric)
  language sql stable security invoker set search_path = '' as $$ select * from private.familia_asistencia(p_estudiante, p_periodo) $$;
create or replace function public.familia_ausencias(p_estudiante uuid, p_periodo int default null)
  returns table (fecha date, materia text, lecciones int, tardias int, ausencias_injustificadas int, justificadas int, escapadas int)
  language sql stable security invoker set search_path = '' as $$ select * from private.familia_ausencias(p_estudiante, p_periodo) $$;
create or replace function public.encargado_de(p_estudiante uuid) returns jsonb
  language sql stable security invoker set search_path = '' as $$ select private.encargado_de(p_estudiante) $$;
create or replace function public.buzon_escribir(p_estudiante uuid, p_asunto text, p_cuerpo text, p_hilo uuid default null) returns uuid
  language sql security invoker set search_path = '' as $$ select private.buzon_escribir(p_estudiante, p_asunto, p_cuerpo, p_hilo) $$;
create or replace function public.buzon_responder(p_hilo uuid, p_cuerpo text) returns uuid
  language sql security invoker set search_path = '' as $$ select private.buzon_responder(p_hilo, p_cuerpo) $$;
create or replace function public.buzon_mis_hilos()
  returns table (id uuid, asunto text, estudiante text, con text, ultimo_mensaje_en timestamptz, no_leidos int, puede_responder boolean)
  language sql stable security invoker set search_path = '' as $$ select * from private.buzon_mis_hilos() $$;
create or replace function public.buzon_hilo(p_hilo uuid) returns jsonb
  language sql security invoker set search_path = '' as $$ select private.buzon_hilo(p_hilo) $$;
create or replace function public.buzon_no_leidos() returns int
  language sql stable security invoker set search_path = '' as $$ select private.buzon_no_leidos() $$;

revoke all on function
  public.encargados_del_colegio(), public.guardar_encargado(jsonb), public.quitar_encargado(uuid), public.estado_encargado(uuid, boolean),
  public.cambiar_ajustes_buzon(int), public.familia_yo(), public.familia_asistencia(uuid, int), public.familia_ausencias(uuid, int),
  public.encargado_de(uuid), public.buzon_escribir(uuid, text, text, uuid), public.buzon_responder(uuid, text),
  public.buzon_mis_hilos(), public.buzon_hilo(uuid), public.buzon_no_leidos()
from public, anon;
grant execute on function
  public.encargados_del_colegio(), public.guardar_encargado(jsonb), public.quitar_encargado(uuid), public.estado_encargado(uuid, boolean),
  public.cambiar_ajustes_buzon(int), public.familia_yo(), public.familia_asistencia(uuid, int), public.familia_ausencias(uuid, int),
  public.encargado_de(uuid), public.buzon_escribir(uuid, text, text, uuid), public.buzon_responder(uuid, text),
  public.buzon_mis_hilos(), public.buzon_hilo(uuid), public.buzon_no_leidos()
to authenticated;

-- ============ RLS: solo lectura ============

alter table public.encargados enable row level security;
alter table public.encargado_estudiante enable row level security;
alter table public.buzon_ajustes enable row level security;
alter table public.buzon_hilos enable row level security;
alter table public.buzon_mensajes enable row level security;

create policy "encargados: gestión o el propio" on public.encargados for select to authenticated
  using ((select private.gestiono_encargados(institucion_id)) or id = (select private.mi_encargado_id()));
create policy "vinculos: gestión o el propio" on public.encargado_estudiante for select to authenticated
  using ((select private.gestiono_encargados(institucion_id)) or encargado_id = (select private.mi_encargado_id()));
create policy "ajustes del buzón del colegio" on public.buzon_ajustes for select to authenticated
  using (institucion_id = (select private.mi_institucion_id())
         or institucion_id = (select e.institucion_id from public.encargados e where e.id = (select private.mi_encargado_id())));
-- Decisión 5: solo el docente que escribió y el encargado (ni guía ni administrador).
create policy "hilos: docente autor o encargado" on public.buzon_hilos for select to authenticated
  using (docente_id = (select private.mi_docente_id()) or encargado_id = (select private.mi_encargado_id()));
create policy "mensajes: docente autor o encargado" on public.buzon_mensajes for select to authenticated
  using (exists (select 1 from public.buzon_hilos h where h.id = hilo_id
                 and (h.docente_id = (select private.mi_docente_id()) or h.encargado_id = (select private.mi_encargado_id()))));

revoke all on public.encargados, public.encargado_estudiante, public.buzon_ajustes, public.buzon_hilos, public.buzon_mensajes from anon, authenticated;
grant select on public.encargados, public.encargado_estudiante, public.buzon_ajustes, public.buzon_hilos, public.buzon_mensajes to authenticated;
