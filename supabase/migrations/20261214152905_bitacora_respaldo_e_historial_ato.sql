-- Bitácora mensual de boletas ATO, respaldo completo e historial ATO por estudiante (2026-12-14).
--
-- Decisiones del usuario:
--   - El envío a SharePoint no cambia: cada docente sube su Excel a la carpeta de su nivel.
--   - Bitácora mensual: un registro JSON con TODAS las boletas creadas en la web durante el mes
--     (por fecha de creación, hora de Costa Rica). Se genera solo el día 1 a las 00:05 con el mes
--     anterior, y también se puede generar a mano. La consultan el admin y los docentes con "Respaldo".
--   - Respaldo (2026-12-14, el plan gratis de Supabase no da respaldos descargables): el administrador y
--     los docentes con docentes.puede_respaldar pueden ver y descargar las bitácoras y un RESPALDO COMPLETO
--     del colegio (todas las tablas, como JSON) cuando quieran, para guardarlo en su propia carpeta.
--     Cada respaldo completo descargado queda anotado (quién, cuándo, tamaño y SHA-256).
--   - Historial ATO: al crear una boleta, un docente con permiso ve cuántas boletas tiene ya el
--     estudiante y un resumen (fecha, estado, sección, cuántas alertas). Es una consulta oculta:
--     solo la ven el administrador y los docentes con docentes.puede_ver_historial_ato.
--
-- Diseño:
--   - Cada generación es una fila nueva en public.bitacoras_ato (no se pisa ninguna): queda la foto
--     automática del cierre y cualquier regeneración manual posterior. El JSON va en `contenido`,
--     con su SHA-256. Nadie puede editarlas ni borrarlas por la API (solo lectura).
--   - Los permisos se comprueban en la base (funciones private, security definer), no en la página.

alter table public.docentes
  add column if not exists puede_ver_historial_ato boolean not null default false,
  add column if not exists puede_respaldar boolean not null default false;

create table if not exists public.bitacoras_ato (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  mes date not null check (mes = date_trunc('month', mes)::date),
  origen text not null check (origen in ('automatico', 'manual')),
  generado_por uuid references public.docentes(id) on delete set null,
  generado_en timestamptz not null default now(),
  total_boletas int not null,
  sha256 text not null,
  contenido jsonb not null
);
create index if not exists bitacoras_ato_inst_mes_idx on public.bitacoras_ato (institucion_id, mes desc, generado_en desc);
create index if not exists bitacoras_ato_generado_por_idx on public.bitacoras_ato (generado_por);
-- Para buscar rápido las boletas de un mes y las de un estudiante.
create index if not exists boletas_inst_creado_idx on public.boletas (institucion_id, creado_en);

create table if not exists public.respaldos_descargas (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  docente_id uuid references public.docentes(id) on delete set null,
  descargado_en timestamptz not null default now(),
  bytes int not null,
  sha256 text not null
);
create index if not exists respaldos_descargas_inst_idx on public.respaldos_descargas (institucion_id, descargado_en desc);
create index if not exists respaldos_descargas_docente_idx on public.respaldos_descargas (docente_id);

-- ¿El usuario que llama es admin o tiene "Respaldo" en ese colegio?
create or replace function private.puedo_respaldar(p_inst uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.docentes d
     where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
       and d.institucion_id = p_inst and (d.es_admin or d.puede_respaldar))
$$;
revoke all on function private.puedo_respaldar(uuid) from public, anon;
grant execute on function private.puedo_respaldar(uuid) to authenticated;

alter table public.bitacoras_ato enable row level security;
drop policy if exists "bitacoras admin lectura" on public.bitacoras_ato;
drop policy if exists "bitacoras lectura con permiso" on public.bitacoras_ato;
create policy "bitacoras lectura con permiso" on public.bitacoras_ato for select to authenticated
  using ((select private.puedo_respaldar(institucion_id)));
revoke all on public.bitacoras_ato from anon, authenticated;
grant select on public.bitacoras_ato to authenticated;

alter table public.respaldos_descargas enable row level security;
drop policy if exists "respaldos lectura con permiso" on public.respaldos_descargas;
create policy "respaldos lectura con permiso" on public.respaldos_descargas for select to authenticated
  using ((select private.puedo_respaldar(institucion_id)));
revoke all on public.respaldos_descargas from anon, authenticated;
grant select on public.respaldos_descargas to authenticated;

-- ============ Lógica privada (security definer) ============

-- Arma el JSON de un mes para un colegio.
create or replace function private.armar_bitacora_ato(p_inst uuid, p_mes date)
returns jsonb
language sql stable security definer set search_path = '' as $$
  with b as (
    select bo.*,
           (bo.creado_en at time zone 'America/Costa_Rica') as creada_local
      from public.boletas bo
     where bo.institucion_id = p_inst
       and bo.creado_en >= (p_mes::timestamp at time zone 'America/Costa_Rica')
       and bo.creado_en < ((p_mes + interval '1 month')::timestamp at time zone 'America/Costa_Rica')
  ),
  fila as (
    select b.id, b.creada_local, b.estado, coalesce(n.nombre, '') as nivel, coalesce(n.orden, 0) as nivel_orden,
           coalesce(s.nombre, '') as seccion,
           jsonb_build_object(
             'id', b.id,
             'id_externo', b.id_externo,
             'creada_en', to_char(b.creada_local, 'YYYY-MM-DD"T"HH24:MI:SS'),
             'fecha_registro', b.fecha_registro,
             'fecha_activacion', b.fecha_activacion,
             'fecha_cierre', b.fecha_cierre,
             'estado', b.estado,
             'nivel', coalesce(n.nombre, ''),
             'seccion', coalesce(s.nombre, ''),
             'estudiante', jsonb_build_object(
               'id_externo', e.id_externo, 'cedula', e.cedula,
               'nombre_completo', coalesce(nullif(e.nombre_completo, ''), trim(e.nombre || ' ' || e.apellido1 || ' ' || e.apellido2))),
             'creada_por', case when d.id is null then null else jsonb_build_object(
               'id_externo', d.id_externo, 'nombre', d.nombre_completo, 'correo', d.correo) end,
             'total_alertas', (select count(*) from public.boleta_alertas ba where ba.boleta_id = b.id),
             'alertas', coalesce((select jsonb_agg(jsonb_build_object('codigo', i.codigo, 'dimension', i.dimension, 'descripcion', i.descripcion) order by i.codigo)
                                    from public.boleta_alertas ba join public.ato_indicadores i on i.codigo = ba.codigo
                                   where ba.boleta_id = b.id), '[]'::jsonb),
             'acciones', (select count(*) from public.plan_acciones pa where pa.boleta_id = b.id),
             'contactos_familia', (select count(*) from public.contactos_familia cf where cf.boleta_id = b.id),
             'observaciones', b.observaciones
           ) as j
      from b
      join public.estudiantes e on e.id = b.estudiante_id
      left join public.secciones s on s.id = b.seccion_id
      left join public.niveles n on n.id = s.nivel_id
      left join public.docentes d on d.id = b.creado_por
  )
  select jsonb_build_object(
    'formato', 'bitacora-ato-mensual',
    'version', '1.0',
    'colegio', (select jsonb_build_object('nombre', i.nombre, 'codigo_mep', i.codigo_mep, 'id_externo', i.id_externo)
                  from public.instituciones i where i.id = p_inst),
    'mes', to_char(p_mes, 'YYYY-MM'),
    'zona_horaria', 'America/Costa_Rica',
    'criterio', 'Boletas creadas en la web durante el mes (fecha y hora de creación). El estado es el que tenían al generar la bitácora.',
    'resumen', jsonb_build_object(
      'total', (select count(*) from fila),
      'por_estado', coalesce((select jsonb_object_agg(estado, c) from (select estado, count(*) c from fila group by estado) x), '{}'::jsonb),
      'por_nivel', coalesce((select jsonb_object_agg(nivel, c) from (select nivel, count(*) c from fila group by nivel) x), '{}'::jsonb),
      'por_seccion', coalesce((select jsonb_object_agg(seccion, c) from (select seccion, count(*) c from fila group by seccion) x), '{}'::jsonb),
      'alertas_mas_frecuentes', coalesce((
        select jsonb_agg(jsonb_build_object('codigo', codigo, 'descripcion', descripcion, 'veces', veces) order by veces desc, codigo)
          from (select i.codigo, i.descripcion, count(*) veces
                  from b join public.boleta_alertas ba on ba.boleta_id = b.id
                  join public.ato_indicadores i on i.codigo = ba.codigo
                 group by i.codigo, i.descripcion
                 order by count(*) desc, i.codigo limit 10) t), '[]'::jsonb)
    ),
    'boletas', coalesce((select jsonb_agg(j order by nivel_orden, seccion, creada_local) from fila), '[]'::jsonb)
  )
$$;

-- Guarda una bitácora (fila nueva) y devuelve su id.
create or replace function private.guardar_bitacora_ato(p_inst uuid, p_mes date, p_origen text, p_por uuid)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_c jsonb; v_id uuid; v_quien jsonb;
begin
  select case when d.id is null then null else jsonb_build_object('id_externo', d.id_externo, 'nombre', d.nombre_completo) end
    into v_quien from public.docentes d where d.id = p_por;
  v_c := private.armar_bitacora_ato(p_inst, p_mes)
         || jsonb_build_object('generado_en', to_char(now() at time zone 'America/Costa_Rica', 'YYYY-MM-DD"T"HH24:MI:SS'),
                               'origen', p_origen, 'generado_por', v_quien);
  insert into public.bitacoras_ato (institucion_id, mes, origen, generado_por, total_boletas, sha256, contenido)
  values (p_inst, p_mes, p_origen, p_por, (v_c->'resumen'->>'total')::int,
          encode(sha256(convert_to(v_c::text, 'UTF8')), 'hex'), v_c)
  returning id into v_id;
  return v_id;
end $$;

-- La pide el administrador (o un docente con "Respaldo") desde la página de respaldo.
-- p_mes: cualquier día del mes (se toma el día 1).
create or replace function private.generar_bitacora_ato(p_mes date)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid;
  v_mes date := date_trunc('month', p_mes)::date;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.puedo_respaldar(v_inst) then
    raise exception 'No tienes permiso para la bitácora y el respaldo. Pídeselo al administrador.' using errcode = '42501';
  end if;
  if p_mes is null or v_mes > date_trunc('month', (now() at time zone 'America/Costa_Rica'))::date then
    raise exception 'Elige un mes que ya empezó.' using errcode = 'P0001';
  end if;
  if v_mes < date '2020-01-01' then
    raise exception 'Ese mes es demasiado antiguo.' using errcode = 'P0001';
  end if;
  return private.guardar_bitacora_ato(v_inst, v_mes, 'manual', v_doc);
end $$;

-- Respaldo completo del colegio: cada tabla como lista de filas (to_jsonb), para poder reconstruir todo.
-- Devuelve el texto exacto del archivo y anota la descarga con su SHA-256.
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
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;

-- La corre pg_cron el día 1: guarda el mes anterior de cada colegio (una vez por mes).
create or replace function private.generar_bitacoras_automaticas()
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_mes date := date_trunc('month', (now() at time zone 'America/Costa_Rica')::date - 1)::date;
  v_i record; v_n int := 0;
begin
  for v_i in select i.id from public.instituciones i loop
    if not exists (select 1 from public.bitacoras_ato ba where ba.institucion_id = v_i.id and ba.mes = v_mes and ba.origen = 'automatico') then
      perform private.guardar_bitacora_ato(v_i.id, v_mes, 'automatico', null);
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;

-- Historial ATO de un estudiante (consulta oculta). Solo admin o docentes con el permiso.
create or replace function private.historial_ato_estudiante(p_estudiante uuid)
returns table (boleta_id uuid, id_externo text, fecha_registro date, estado text, seccion text, nivel text, anio int, total_alertas int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_inst uuid; v_admin boolean; v_permiso boolean;
begin
  select d.institucion_id, d.es_admin, d.puede_ver_historial_ato into v_inst, v_admin, v_permiso
    from public.docentes d
   where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
   limit 1;
  if v_inst is null then
    raise exception 'Tu correo no está registrado como docente activo.' using errcode = '42501';
  end if;
  if not (v_admin or v_permiso) then
    raise exception 'No tienes permiso para ver el historial ATO.' using errcode = '42501';
  end if;
  perform 1 from public.estudiantes e where e.id = p_estudiante and e.institucion_id = v_inst;
  if not found then raise exception 'No encontré ese estudiante en tu colegio.' using errcode = 'P0002'; end if;

  return query
    select b.id, b.id_externo, b.fecha_registro, b.estado, coalesce(s.nombre, ''), coalesce(n.nombre, ''), a.anio,
           (select count(*)::int from public.boleta_alertas ba where ba.boleta_id = b.id)
      from public.boletas b
      left join public.secciones s on s.id = b.seccion_id
      left join public.niveles n on n.id = s.nivel_id
      left join public.anios_lectivos a on a.id = s.anio_lectivo_id
     where b.estudiante_id = p_estudiante and b.institucion_id = v_inst and b.estado <> 'Eliminada'
     order by b.fecha_registro desc, b.creado_en desc;
end $$;

revoke all on function private.armar_bitacora_ato(uuid, date), private.guardar_bitacora_ato(uuid, date, text, uuid),
  private.generar_bitacoras_automaticas(), private.generar_bitacora_ato(date), private.historial_ato_estudiante(uuid),
  private.respaldo_completo()
  from public, anon, authenticated;
grant execute on function private.generar_bitacora_ato(date), private.historial_ato_estudiante(uuid), private.respaldo_completo() to authenticated;

-- ============ Funciones públicas (rpc; security invoker) ============

create or replace function public.generar_bitacora_ato(p_mes date)
returns uuid
language sql security invoker set search_path = '' as $$ select private.generar_bitacora_ato(p_mes) $$;

create or replace function public.historial_ato_estudiante(p_estudiante uuid)
returns table (boleta_id uuid, id_externo text, fecha_registro date, estado text, seccion text, nivel text, anio int, total_alertas int)
language sql stable security invoker set search_path = '' as $$ select * from private.historial_ato_estudiante(p_estudiante) $$;

create or replace function public.respaldo_completo()
returns text
language sql volatile security invoker set search_path = '' as $$ select private.respaldo_completo() $$;

revoke all on function public.generar_bitacora_ato(date), public.historial_ato_estudiante(uuid), public.respaldo_completo() from public, anon;
grant execute on function public.generar_bitacora_ato(date), public.historial_ato_estudiante(uuid), public.respaldo_completo() to authenticated;

-- ============ Tarea mensual (pg_cron) ============
-- Día 1 de cada mes a las 06:05 UTC = 00:05 en Costa Rica (UTC-6, sin horario de verano).
-- Si pg_cron no está disponible (pruebas locales), se omite.
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'bitacora-ato-mensual';
    perform cron.schedule('bitacora-ato-mensual', '5 6 1 * *', 'select private.generar_bitacoras_automaticas()');
  end if;
end
$do$;
