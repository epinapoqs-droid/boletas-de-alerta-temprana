-- Mensajes predeterminados con código y difusión a las familias (2026-12-17).
--
-- Decisiones de Carlos (PENDIENTES-BOLETAS-WEB.md 0b; 04-notas-e-ideas/PROPUESTA-MENSAJES-FAMILIAS.md v2):
--   1. Todos empiezan «Buenas tardes, padre de familia o encargado. El siguiente mensaje es para…», con el asunto ya fijo.
--   2. Individuales (un estudiante): ausencias, tardías, conducta y citas. Van al buzón de siempre (buzon_hilos /
--      buzon_mensajes), así la familia los lee y responde como hoy. Se guarda el texto que se envió MÁS el código y la
--      versión y los datos (variables), para contar mensajes por tipo y saber exactamente qué plantilla se usó.
--   3. Grupales (difusión a una o varias secciones): reuniones, trabajos y tareas, documentos y datos de contacto.
--      Se guardan UNA vez (buzon_difusiones) con una fila corta por familia (buzon_difusion_destinos); el texto se
--      arma al leer con la versión, que nunca cambia. La familia lee y puede marcar «Recibido».
--   4. Ausencias acumuladas (AUS-03) solo cuando el docente lo envía (nada automático).
--   5. Conducta (INC-*): la puede enviar cualquier docente del colegio (cualquier_docente).
--   6. Documentos (DOC-01): el docente escribe el asunto del documento (campo {detalle}).
--   7. Sin felicitaciones. Documentos de un solo estudiante = mensaje libre (buzon_escribir de siempre).
--
-- Reglas de diseño:
--   - Versiones inmutables: un disparador impide cambiar o borrar una versión; corregir = versión nueva. Los mensajes
--     viejos siguen apuntando a la versión con que se enviaron.
--   - Catálogo general (institucion_id null) con ids FIJOS, para que un respaldo restaurado en otro proyecto
--     encuentre las mismas versiones. Cada colegio puede tener su propia versión de un código (tiene prioridad)
--     o desactivar uno del catálogo.
--   - Los datos del docente se validan en la base (fecha, hora, cantidad, largo, sin llaves); estudiante, sección
--     y docente los llena la base, nunca el navegador.
--   - Escritura solo por funciones (private, security definer); tablas de solo lectura con RLS por conjunto
--     («in (select …)»), índices en todas las llaves foráneas.
--   - No cambia ninguna función ni política existente del buzón: solo se agregan dos columnas opcionales a
--     buzon_mensajes (nulas en todos los mensajes de hoy).

-- ============ Tablas ============

create table public.buzon_plantillas (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid references public.instituciones(id) on delete restrict,   -- null = catálogo general
  codigo text not null check (codigo ~ '^[A-Z]{3}-[0-9]{2}$'),
  categoria text not null check (categoria in ('Ausencias', 'Tardías', 'Conducta', 'Citas', 'Reuniones', 'Trabajos y tareas', 'Documentos')),
  alcance text not null check (alcance in ('individual', 'grupal')),
  cualquier_docente boolean not null default false,   -- true: cualquier docente del colegio (no solo los de la sección)
  activa boolean not null default true,
  orden int not null default 100,
  creado_en timestamptz not null default now(),
  check (not (cualquier_docente and alcance = 'grupal')),
  unique nulls not distinct (institucion_id, codigo)
);

create table public.buzon_plantilla_versiones (
  id uuid primary key default gen_random_uuid(),
  plantilla_id uuid not null references public.buzon_plantillas(id) on delete restrict,
  institucion_id uuid references public.instituciones(id) on delete restrict,   -- la del catálogo (lo pone el disparador)
  version int not null check (version >= 1),
  asunto text not null check (char_length(asunto) between 1 and 150),
  cuerpo text not null check (char_length(cuerpo) between 1 and 2000),
  campos text[] not null default '{}',                                         -- lo calcula el disparador
  creado_por uuid references public.docentes(id) on delete set null,
  creado_en timestamptz not null default now(),
  unique (plantilla_id, version)
);
create index buzon_plantilla_versiones_institucion_id_idx on public.buzon_plantilla_versiones (institucion_id);
create index buzon_plantilla_versiones_creado_por_idx on public.buzon_plantilla_versiones (creado_por);

alter table public.buzon_mensajes
  add column plantilla_version_id uuid references public.buzon_plantilla_versiones(id) on delete restrict,
  add column variables jsonb,
  add constraint buzon_mensajes_variables_con_plantilla
    check (variables is null or (plantilla_version_id is not null and jsonb_typeof(variables) = 'object'));
create index buzon_mensajes_plantilla_version_id_idx on public.buzon_mensajes (plantilla_version_id) where plantilla_version_id is not null;

create table public.buzon_difusiones (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  docente_id uuid references public.docentes(id) on delete set null,
  plantilla_version_id uuid not null references public.buzon_plantilla_versiones(id) on delete restrict,
  variables jsonb not null default '{}' check (jsonb_typeof(variables) = 'object'),   -- incluye el nombre del docente al enviar
  total_destinos int not null default 0 check (total_destinos >= 0),
  creado_en timestamptz not null default now()
);
create index buzon_difusiones_docente_idx on public.buzon_difusiones (docente_id, creado_en desc);
create index buzon_difusiones_institucion_id_idx on public.buzon_difusiones (institucion_id);
create index buzon_difusiones_plantilla_version_id_idx on public.buzon_difusiones (plantilla_version_id);

create table public.buzon_difusion_secciones (
  difusion_id uuid not null references public.buzon_difusiones(id) on delete restrict,
  seccion_id uuid not null references public.secciones(id) on delete restrict,
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  primary key (difusion_id, seccion_id)
);
create index buzon_difusion_secciones_seccion_id_idx on public.buzon_difusion_secciones (seccion_id);
create index buzon_difusion_secciones_institucion_id_idx on public.buzon_difusion_secciones (institucion_id);

create table public.buzon_difusion_destinos (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  difusion_id uuid not null,
  seccion_id uuid not null,
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  encargado_id uuid not null references public.encargados(id) on delete restrict,
  leido_en timestamptz,
  recibido_en timestamptz,
  unique (difusion_id, estudiante_id),
  -- La sección del destino tiene que ser una de las secciones de esa difusión.
  foreign key (difusion_id, seccion_id) references public.buzon_difusion_secciones(difusion_id, seccion_id) on delete restrict
);
create index buzon_difusion_destinos_difusion_seccion_idx on public.buzon_difusion_destinos (difusion_id, seccion_id);
create index buzon_difusion_destinos_encargado_idx on public.buzon_difusion_destinos (encargado_id);
create index buzon_difusion_destinos_estudiante_id_idx on public.buzon_difusion_destinos (estudiante_id);
create index buzon_difusion_destinos_institucion_id_idx on public.buzon_difusion_destinos (institucion_id);

-- ============ Funciones auxiliares (solo las usan otras funciones) ============

-- Campos {nombre} que aparecen en un texto.
create or replace function private.buzon_campos(p_texto text)
returns text[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct m[1] order by m[1]), '{}') from regexp_matches(p_texto, '\{([a-z_]+)\}', 'g') m
$$;

-- Llena los {campos} con los valores (los valores ya no traen llaves: no se vuelven a reemplazar).
create or replace function private.buzon_render(p_texto text, p_vars jsonb)
returns text language plpgsql immutable set search_path = '' as $$
declare k text; v text; r text := p_texto;
begin
  for k, v in select e.key, e.value from jsonb_each_text(coalesce(p_vars, '{}'::jsonb)) e loop
    r := replace(r, '{' || k || '}', coalesce(v, ''));
  end loop;
  return r;
end $$;

-- Valida los datos que escribe el docente y los deja listos para mostrar. Solo guarda los que usa la plantilla.
create or replace function private.buzon_normalizar(p_campos text[], p_vars jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare r jsonb := '{}'; k text; v text; d date;
begin
  p_vars := coalesce(p_vars, '{}'::jsonb);
  if jsonb_typeof(p_vars) <> 'object' then raise exception 'Los datos del mensaje no son válidos.' using errcode = 'P0001'; end if;
  for k, v in select e.key, e.value from jsonb_each_text(p_vars) e loop
    if k not in ('fecha', 'hora', 'lugar', 'materia', 'cantidad', 'detalle') then
      raise exception 'Dato no permitido en el mensaje: %.', k using errcode = 'P0001';
    end if;
    v := btrim(coalesce(v, ''));
    continue when v = '';
    if v ~ '[{}<>]' then raise exception 'El dato «%» tiene caracteres no permitidos.', k using errcode = 'P0001'; end if;
    if k = 'fecha' then
      if v !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'La fecha debe venir como AAAA-MM-DD.' using errcode = 'P0001'; end if;
      begin d := v::date; exception when others then raise exception 'La fecha % no es válida.', v using errcode = 'P0001'; end;
      v := to_char(d, 'DD/MM/YYYY');
    elsif k = 'hora' then
      if v !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception 'La hora debe venir como HH:MM.' using errcode = 'P0001'; end if;
    elsif k = 'cantidad' then
      if v !~ '^[0-9]{1,3}$' or v::int < 1 then raise exception 'La cantidad debe ser un número de 1 a 999.' using errcode = 'P0001'; end if;
      v := (v::int)::text;
    elsif k = 'detalle' then
      if char_length(v) > 150 then raise exception 'El asunto pasa de 150 caracteres.' using errcode = 'P0001'; end if;
    elsif char_length(v) > 100 then
      raise exception 'El dato «%» pasa de 100 caracteres.', k using errcode = 'P0001';
    end if;
    if k = any(p_campos) then r := r || jsonb_build_object(k, v); end if;
  end loop;
  foreach k in array p_campos loop
    if k in ('fecha', 'hora', 'lugar', 'materia', 'cantidad', 'detalle') and not (r ? k) then
      raise exception 'Falta el dato «%» del mensaje.', k using errcode = 'P0001';
    end if;
  end loop;
  return r;
end $$;

-- Disparadores: las versiones no se cambian ni se borran; las plantillas no se borran ni cambian de código.
create or replace function private.buzon_version_guardia()
returns trigger language plpgsql set search_path = '' as $$
declare v_inst uuid; malos text[];
begin
  if tg_op <> 'INSERT' then
    raise exception 'Las versiones de un mensaje predeterminado no se cambian ni se borran: se crea una versión nueva.' using errcode = '42501';
  end if;
  select p.institucion_id into v_inst from public.buzon_plantillas p where p.id = new.plantilla_id;
  new.institucion_id := v_inst;
  new.campos := private.buzon_campos(new.asunto || ' ' || new.cuerpo);
  select array_agg(c) into malos from unnest(new.campos) c
   where c not in ('estudiante', 'seccion', 'docente', 'fecha', 'hora', 'lugar', 'materia', 'cantidad', 'detalle');
  if malos is not null then
    raise exception 'Campos desconocidos en el mensaje: %.', array_to_string(malos, ', ') using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger buzon_version_guardia before insert or update or delete on public.buzon_plantilla_versiones
  for each row execute function private.buzon_version_guardia();

create or replace function private.buzon_plantilla_guardia()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Los mensajes predeterminados no se borran: se desactivan.' using errcode = '42501';
  end if;
  if new.codigo <> old.codigo or new.alcance <> old.alcance or new.institucion_id is distinct from old.institucion_id then
    raise exception 'El código, el alcance y el colegio de un mensaje predeterminado no cambian.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger buzon_plantilla_guardia before update or delete on public.buzon_plantillas
  for each row execute function private.buzon_plantilla_guardia();

-- Plantilla vigente de un código para un colegio: la del colegio manda sobre la general; la versión es la última
-- del colegio, o la última general si el colegio solo la activó o desactivó.
create or replace function private.buzon_plantilla_vigente(p_inst uuid, p_codigo text,
  out plantilla_id uuid, out version_id uuid, out codigo text, out categoria text, out alcance text,
  out cualquier_docente boolean, out activa boolean, out orden int, out asunto text, out cuerpo text, out campos text[], out version int)
language sql stable security definer set search_path = '' as $$
  with p as (
    select b.* from public.buzon_plantillas b
     where b.codigo = upper(btrim(p_codigo)) and (b.institucion_id = p_inst or b.institucion_id is null)
     order by b.institucion_id nulls last limit 1),
  v as (
    select pv.* from public.buzon_plantilla_versiones pv
      join public.buzon_plantillas b on b.id = pv.plantilla_id
     where b.codigo = upper(btrim(p_codigo)) and (b.institucion_id = p_inst or b.institucion_id is null)
     order by b.institucion_id nulls last, pv.version desc limit 1)
  select p.id, v.id, p.codigo, p.categoria, p.alcance, p.cualquier_docente, p.activa, p.orden,
         v.asunto, v.cuerpo, v.campos, v.version
    from p left join v on true
$$;

-- ============ Funciones del docente ============

create or replace function private.buzon_plantillas_disponibles()
returns table (codigo text, categoria text, alcance text, cualquier_docente boolean, version_id uuid, version int,
               asunto text, cuerpo text, campos text[])
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.docente_actual() x;
  return query
    select r.codigo, r.categoria, r.alcance, r.cualquier_docente, r.version_id, r.version, r.asunto, r.cuerpo, r.campos
      from (select distinct b.codigo from public.buzon_plantillas b where b.institucion_id = v_inst or b.institucion_id is null) c
      cross join lateral private.buzon_plantilla_vigente(v_inst, c.codigo) r
     where r.activa and r.version_id is not null
     order by r.orden, r.codigo;
end $$;

-- Mensaje predeterminado a UNA familia: va al buzón de siempre (hilo nuevo o sigue uno del docente).
create or replace function private.buzon_escribir_plantilla(p_estudiante uuid, p_codigo text, p_variables jsonb, p_hilo uuid default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; pl record; v_vars jsonb; v_todo jsonb; v_est uuid; v_enc uuid; v_hilo uuid; n int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select * into pl from private.buzon_plantilla_vigente(v_inst, p_codigo);
  if pl.version_id is null or not pl.activa then raise exception 'No encontré ese mensaje predeterminado.' using errcode = 'P0002'; end if;
  if pl.alcance <> 'individual' then
    raise exception 'Ese mensaje es para secciones completas: envíalo como difusión.' using errcode = 'P0001';
  end if;
  v_vars := private.buzon_normalizar(pl.campos, p_variables);

  select count(*) into n from public.buzon_mensajes m
   where m.autor_docente_id = v_doc and m.creado_en > now() - interval '1 hour';
  if n >= 30 then raise exception 'Llegaste al máximo de 30 mensajes por hora. Intenta más tarde.' using errcode = 'P0001'; end if;

  if p_hilo is not null then
    select h.id, h.encargado_id, h.estudiante_id into v_hilo, v_enc, v_est
      from public.buzon_hilos h where h.id = p_hilo and h.docente_id = v_doc;
    if v_hilo is null then raise exception 'No encontré esa conversación.' using errcode = 'P0002'; end if;
  else
    v_est := p_estudiante;
    if pl.cualquier_docente then
      if not exists (select 1 from public.matriculas m where m.estudiante_id = v_est and m.vigente and m.institucion_id = v_inst) then
        raise exception 'Ese estudiante no está matriculado en tu colegio.' using errcode = '42501';
      end if;
    elsif not private.puedo_ver_estudiante(v_est) then
      raise exception 'Solo puedes escribir a encargados de estudiantes de tus secciones.' using errcode = '42501';
    end if;
    v_enc := private.encargado_vigente(v_est);
    if v_enc is null then raise exception 'Ese estudiante no tiene encargado registrado.' using errcode = 'P0001'; end if;
  end if;

  v_todo := v_vars || jsonb_build_object(
    'estudiante', (select st.nombre_completo from public.estudiantes st where st.id = v_est),
    'seccion', coalesce((select s.nombre from public.matriculas m join public.secciones s on s.id = m.seccion_id
                          where m.estudiante_id = v_est and m.vigente limit 1), ''),
    'docente', (select d.nombre_completo from public.docentes d where d.id = v_doc));

  if v_hilo is null then
    insert into public.buzon_hilos (institucion_id, estudiante_id, encargado_id, docente_id, asunto)
    values (v_inst, v_est, v_enc, v_doc, left(private.buzon_render(pl.asunto, v_todo), 150))
    returning id into v_hilo;
  end if;
  insert into public.buzon_mensajes (institucion_id, hilo_id, autor_tipo, autor_docente_id, cuerpo, plantilla_version_id, variables)
  values (v_inst, v_hilo, 'docente', v_doc, left(private.buzon_render(pl.cuerpo, v_todo), 5000), pl.version_id, v_vars);
  update public.buzon_hilos set ultimo_mensaje_en = now() where id = v_hilo;
  return v_hilo;
end $$;

-- Difusión a una o varias secciones del docente. Devuelve {id, destinos, sin_cuenta}.
create or replace function private.buzon_difundir(p_secciones uuid[], p_codigo text, p_variables jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; pl record; v_vars jsonb; v_sec uuid[]; n int; v_id uuid; v_dest int; v_sin int;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  select * into pl from private.buzon_plantilla_vigente(v_inst, p_codigo);
  if pl.version_id is null or not pl.activa then raise exception 'No encontré ese mensaje predeterminado.' using errcode = 'P0002'; end if;
  if pl.alcance <> 'grupal' then
    raise exception 'Ese mensaje es para una sola familia: envíalo desde el estudiante.' using errcode = 'P0001';
  end if;
  v_sec := array(select distinct s from unnest(coalesce(p_secciones, '{}'::uuid[])) s where s is not null);
  if cardinality(v_sec) = 0 then raise exception 'Elige al menos una sección.' using errcode = 'P0001'; end if;
  if cardinality(v_sec) > 20 then raise exception 'Puedes elegir hasta 20 secciones por envío.' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(v_sec) s where s not in (select private.mis_secciones())) then
    raise exception 'Solo puedes enviar a tus secciones.' using errcode = '42501';
  end if;
  select count(*) into n from public.buzon_difusiones d where d.docente_id = v_doc and d.creado_en > now() - interval '1 day';
  if n >= 10 then raise exception 'Llegaste al máximo de 10 envíos a secciones por día. Intenta mañana.' using errcode = 'P0001'; end if;

  v_vars := private.buzon_normalizar(pl.campos, p_variables)
            || jsonb_build_object('docente', (select d.nombre_completo from public.docentes d where d.id = v_doc));

  insert into public.buzon_difusiones (institucion_id, docente_id, plantilla_version_id, variables)
  values (v_inst, v_doc, pl.version_id, v_vars) returning id into v_id;
  insert into public.buzon_difusion_secciones (difusion_id, seccion_id, institucion_id)
  select v_id, s, v_inst from unnest(v_sec) s;
  -- Una fila por estudiante con encargado vigente y activo (hermanos en la misma difusión: una por cada uno).
  insert into public.buzon_difusion_destinos (institucion_id, difusion_id, seccion_id, estudiante_id, encargado_id)
  select distinct on (m.estudiante_id) v_inst, v_id, m.seccion_id, m.estudiante_id, ee.encargado_id
    from public.matriculas m
    join public.encargado_estudiante ee on ee.estudiante_id = m.estudiante_id and ee.hasta is null
    join public.encargados e on e.id = ee.encargado_id and e.estado = 'active'
   where m.vigente and m.institucion_id = v_inst and m.seccion_id = any(v_sec)
   order by m.estudiante_id;
  get diagnostics v_dest = row_count;
  if v_dest = 0 then
    raise exception 'Ninguna familia de esas secciones tiene encargado registrado.' using errcode = 'P0001';
  end if;
  update public.buzon_difusiones set total_destinos = v_dest where id = v_id;
  select count(*) into v_sin from public.buzon_difusion_destinos x
    join public.encargados e on e.id = x.encargado_id
   where x.difusion_id = v_id and e.auth_user_id is null;
  return jsonb_build_object('id', v_id, 'destinos', v_dest, 'sin_cuenta', v_sin);
end $$;

-- Mis difusiones, con cuántas familias las leyeron y cuántas marcaron «Recibido».
create or replace function private.buzon_mis_difusiones()
returns table (id uuid, codigo text, asunto text, secciones text, creado_en timestamptz, total int, leidos int, recibidos int)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_doc uuid;
begin
  select x.docente_id into v_doc from private.docente_actual() x;
  return query
    select d.id, b.codigo,
           private.buzon_render(v.asunto, d.variables || jsonb_build_object('seccion', s.nombres, 'estudiante', 'cada estudiante')),
           s.nombres, d.creado_en, d.total_destinos,
           (select count(*)::int from public.buzon_difusion_destinos x where x.difusion_id = d.id and x.leido_en is not null),
           (select count(*)::int from public.buzon_difusion_destinos x where x.difusion_id = d.id and x.recibido_en is not null)
      from public.buzon_difusiones d
      join public.buzon_plantilla_versiones v on v.id = d.plantilla_version_id
      join public.buzon_plantillas b on b.id = v.plantilla_id
      cross join lateral (select string_agg(se.nombre, ', ' order by se.nombre) nombres
                            from public.buzon_difusion_secciones ds join public.secciones se on se.id = ds.seccion_id
                           where ds.difusion_id = d.id) s
     where d.docente_id = v_doc
     order by d.creado_en desc
     limit 100;
end $$;

-- ============ Funciones de la familia ============

create or replace function private.familia_difusiones()
returns table (id uuid, asunto text, cuerpo text, docente text, estudiante text, creado_en timestamptz,
               leido_en timestamptz, recibido_en timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_enc uuid := private.mi_encargado_id();
begin
  if v_enc is null then raise exception 'Tu cuenta de encargado no está activa.' using errcode = '42501'; end if;
  return query
    select x.id, private.buzon_render(v.asunto, z.vars), private.buzon_render(v.cuerpo, z.vars),
           d.variables ->> 'docente', st.nombre_completo, d.creado_en, x.leido_en, x.recibido_en
      from public.buzon_difusion_destinos x
      join public.buzon_difusiones d on d.id = x.difusion_id
      join public.buzon_plantilla_versiones v on v.id = d.plantilla_version_id
      join public.estudiantes st on st.id = x.estudiante_id
      join public.secciones se on se.id = x.seccion_id
      cross join lateral (select d.variables || jsonb_build_object('estudiante', st.nombre_completo, 'seccion', se.nombre) vars) z
     where x.encargado_id = v_enc
     order by d.creado_en desc
     limit 100;
end $$;

create or replace function private.familia_difusion_leer(p_destino uuid, p_recibido boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v_enc uuid := private.mi_encargado_id();
begin
  if v_enc is null then raise exception 'Tu cuenta de encargado no está activa.' using errcode = '42501'; end if;
  update public.buzon_difusion_destinos
     set leido_en = coalesce(leido_en, now()),
         recibido_en = case when p_recibido then coalesce(recibido_en, now()) else recibido_en end
   where id = p_destino and encargado_id = v_enc;
  if not found then raise exception 'No encontré ese mensaje.' using errcode = 'P0002'; end if;
end $$;

create or replace function private.familia_difusiones_no_leidas()
returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.buzon_difusion_destinos x
   where x.encargado_id = (select private.mi_encargado_id()) and x.leido_en is null
$$;

-- ============ Funciones del administrador ============

-- Versión nueva de un mensaje para el colegio (si el código es del catálogo general, crea la del colegio).
create or replace function private.buzon_plantilla_guardar(p_codigo text, p_categoria text, p_alcance text,
  p_asunto text, p_cuerpo text, p_cualquier_docente boolean default false)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean; v_cod text := upper(btrim(coalesce(p_codigo, ''))); g record; p record; v_id uuid;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if not v_admin then raise exception 'Solo el administrador cambia los mensajes predeterminados.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_asunto, ''))) = 0 or char_length(btrim(coalesce(p_cuerpo, ''))) = 0 then
    raise exception 'Escribe el asunto y el texto del mensaje.' using errcode = 'P0001';
  end if;
  select * into g from public.buzon_plantillas b where b.institucion_id is null and b.codigo = v_cod;
  select * into p from public.buzon_plantillas b where b.institucion_id = v_inst and b.codigo = v_cod for update;
  if coalesce(p.alcance, g.alcance, p_alcance) <> p_alcance then
    raise exception 'El código % es %; el alcance no cambia.', v_cod, coalesce(p.alcance, g.alcance) using errcode = 'P0001';
  end if;
  if p.id is null then
    insert into public.buzon_plantillas (institucion_id, codigo, categoria, alcance, cualquier_docente, orden)
    values (v_inst, v_cod, p_categoria, p_alcance, coalesce(p_cualquier_docente, false), coalesce(g.orden, 100))
    returning * into p;
  else
    update public.buzon_plantillas set categoria = p_categoria, cualquier_docente = coalesce(p_cualquier_docente, false)
     where id = p.id;
  end if;
  insert into public.buzon_plantilla_versiones (plantilla_id, version, asunto, cuerpo, creado_por)
  values (p.id, coalesce((select max(v.version) from public.buzon_plantilla_versiones v where v.plantilla_id = p.id), 0) + 1,
          btrim(p_asunto), btrim(p_cuerpo), v_doc)
  returning id into v_id;
  return v_id;
end $$;

create or replace function private.buzon_plantilla_activar(p_codigo text, p_activa boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inst uuid; v_admin boolean; v_cod text := upper(btrim(coalesce(p_codigo, ''))); g record;
begin
  select x.institucion_id, x.es_admin into v_inst, v_admin from private.docente_actual() x;
  if not v_admin then raise exception 'Solo el administrador cambia los mensajes predeterminados.' using errcode = '42501'; end if;
  update public.buzon_plantillas set activa = p_activa where institucion_id = v_inst and codigo = v_cod;
  if found then return; end if;
  select * into g from public.buzon_plantillas b where b.institucion_id is null and b.codigo = v_cod;
  if g.id is null then raise exception 'No encontré el mensaje %.', v_cod using errcode = 'P0002'; end if;
  insert into public.buzon_plantillas (institucion_id, codigo, categoria, alcance, cualquier_docente, activa, orden)
  values (v_inst, g.codigo, g.categoria, g.alcance, g.cualquier_docente, p_activa, g.orden);
end $$;


-- ============ Catálogo general (versión 1). Ids fijos: iguales en todos los proyectos ============

insert into public.buzon_plantillas (id, institucion_id, codigo, categoria, alcance, cualquier_docente, orden) values
  ('5a000000-0000-4000-8000-000000000001', null, 'AUS-01', 'Ausencias', 'individual', false, 10),
  ('5a000000-0000-4000-8000-000000000002', null, 'AUS-02', 'Ausencias', 'individual', false, 20),
  ('5a000000-0000-4000-8000-000000000003', null, 'AUS-03', 'Ausencias', 'individual', false, 30),
  ('5a000000-0000-4000-8000-000000000004', null, 'TAR-01', 'Tardías', 'individual', false, 40),
  ('5a000000-0000-4000-8000-000000000005', null, 'TAR-02', 'Tardías', 'individual', false, 50),
  ('5a000000-0000-4000-8000-000000000006', null, 'INC-01', 'Conducta', 'individual', true, 60),
  ('5a000000-0000-4000-8000-000000000007', null, 'INC-02', 'Conducta', 'individual', true, 70),
  ('5a000000-0000-4000-8000-000000000008', null, 'CIT-01', 'Citas', 'individual', false, 80),
  ('5a000000-0000-4000-8000-000000000009', null, 'CIT-02', 'Citas', 'individual', false, 90),
  ('5a000000-0000-4000-8000-000000000010', null, 'REU-01', 'Reuniones', 'grupal', false, 100),
  ('5a000000-0000-4000-8000-000000000011', null, 'TRA-01', 'Trabajos y tareas', 'grupal', false, 110),
  ('5a000000-0000-4000-8000-000000000012', null, 'TRA-02', 'Trabajos y tareas', 'grupal', false, 120),
  ('5a000000-0000-4000-8000-000000000013', null, 'DOC-01', 'Documentos', 'grupal', false, 130),
  ('5a000000-0000-4000-8000-000000000014', null, 'DOC-02', 'Documentos', 'grupal', false, 140);
insert into public.buzon_plantilla_versiones (id, plantilla_id, version, asunto, cuerpo) values
  ('5a000001-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001', 1, $m$Ausencia de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre una ausencia del estudiante {estudiante}, de la sección {seccion}: no se presentó a la lección de {materia} el {fecha}. Si la ausencia tiene justificación, le agradecemos enviarla dentro del plazo que establece el reglamento.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000002', 1, $m$Justificación pendiente de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre una justificación pendiente del estudiante {estudiante}: la ausencia del {fecha} en {materia} sigue sin justificar. Si existe un motivo, por favor hágalo llegar lo antes posible.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000003', '5a000000-0000-4000-8000-000000000003', 1, $m$Ausencias acumuladas de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre las ausencias acumuladas del estudiante {estudiante}: suma {cantidad} ausencias en {materia}. El colegio abrió un seguimiento de alerta temprana y le pedimos comunicarse con nosotros para acordar cómo apoyarle.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000004', '5a000000-0000-4000-8000-000000000004', 1, $m$Llegada tardía de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre una llegada tardía del estudiante {estudiante}: llegó tarde a la lección de {materia} el {fecha}. Le agradecemos su apoyo para que llegue a tiempo.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000005', '5a000000-0000-4000-8000-000000000005', 1, $m$Llegadas tardías de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre las llegadas tardías del estudiante {estudiante}: suma {cantidad} en {materia}. Si hay alguna dificultad (transporte, horario, salud), por favor comuníquenosla para buscar una solución.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000006', '5a000000-0000-4000-8000-000000000006', 1, $m$Incidencia de conducta de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para informarle sobre una incidencia de conducta del estudiante {estudiante}, registrada el {fecha} en {materia}. Puede ver el detalle en la pestaña «Conducta» de su cuenta.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000007', '5a000000-0000-4000-8000-000000000007', 1, $m$Reunión sobre la conducta de {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para solicitarle una reunión sobre la conducta del estudiante {estudiante}. Le proponemos el {fecha} a las {hora} en {lugar}. Si no puede asistir, por favor indíquenos otro momento.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000008', '5a000000-0000-4000-8000-000000000008', 1, $m$Cita sobre {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para solicitarle una cita sobre el proceso del estudiante {estudiante}. Le proponemos el {fecha} a las {hora} en {lugar}. Por favor confirme si puede asistir.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000009', '5a000000-0000-4000-8000-000000000009', 1, $m$Cita confirmada sobre {estudiante}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para confirmarle la cita sobre el estudiante {estudiante} el {fecha} a las {hora} en {lugar}. Gracias por su disposición.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000010', '5a000000-0000-4000-8000-000000000010', 1, $m$Reunión de padres de familia, sección {seccion}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para convocarle a la reunión de padres de familia de la sección {seccion} el {fecha} a las {hora} en {lugar}. Su asistencia es muy importante.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000011', '5a000000-0000-4000-8000-000000000011', 1, $m$Entrega de {materia}, sección {seccion}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para recordarle que la sección {seccion} tiene una entrega de trabajo o tarea de {materia} el {fecha}. Le agradecemos apoyar a su hijo o hija para que la entregue a tiempo.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000012', '5a000000-0000-4000-8000-000000000012', 1, $m$Evaluación de {materia}, sección {seccion}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para recordarle que la sección {seccion} tiene una evaluación de {materia} el {fecha}. Le agradecemos apoyar a su hijo o hija en la preparación.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000013', '5a000000-0000-4000-8000-000000000013', 1, $m$Documento pendiente: {detalle}$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para recordarle que la sección {seccion} debe entregar el siguiente documento: {detalle}, a más tardar el {fecha}.

Atentamente,
{docente}$m$),
  ('5a000001-0000-4000-8000-000000000014', '5a000000-0000-4000-8000-000000000014', 1, $m$Actualización de datos de contacto$m$,
   $m$Buenas tardes, padre de familia o encargado.

El siguiente mensaje es para pedirle que revise y actualice sus datos de contacto (teléfono, correo y dirección), para poder comunicarnos con usted cuando sea necesario.

Atentamente,
{docente}$m$);

-- ============ Respaldo completo: incluye los mensajes predeterminados del colegio y las difusiones ============
-- (Misma función que en 20261216173040_incidencias_reac.sql, con 5 tablas más. El catálogo general viene en esta migración.)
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
      'buzon_plantillas',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.buzon_plantillas t where t.institucion_id = v_inst),
      'buzon_plantilla_versiones', (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en, t.version), '[]') from public.buzon_plantilla_versiones t where t.institucion_id = v_inst),
      'buzon_difusiones',       (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.buzon_difusiones t where t.institucion_id = v_inst),
      'buzon_difusion_secciones', (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.buzon_difusion_secciones t where t.institucion_id = v_inst),
      'buzon_difusion_destinos',  (select coalesce(jsonb_agg(to_jsonb(t)), '[]') from public.buzon_difusion_destinos t where t.institucion_id = v_inst),
      'incidencias',            (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.incidencias t where t.institucion_id = v_inst),
      'faltas_reac',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.faltas_reac t),
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;


-- ============ Permisos de funciones ============

-- Auxiliares y disparadores: nadie las llama por la API.
revoke all on function private.buzon_campos(text), private.buzon_render(text, jsonb), private.buzon_normalizar(text[], jsonb),
  private.buzon_version_guardia(), private.buzon_plantilla_guardia(), private.buzon_plantilla_vigente(uuid, text)
  from public, anon, authenticated;

revoke all on function private.buzon_plantillas_disponibles(), private.buzon_escribir_plantilla(uuid, text, jsonb, uuid),
  private.buzon_difundir(uuid[], text, jsonb), private.buzon_mis_difusiones(), private.familia_difusiones(),
  private.familia_difusion_leer(uuid, boolean), private.familia_difusiones_no_leidas(),
  private.buzon_plantilla_guardar(text, text, text, text, text, boolean), private.buzon_plantilla_activar(text, boolean)
  from public, anon;
grant execute on function private.buzon_plantillas_disponibles(), private.buzon_escribir_plantilla(uuid, text, jsonb, uuid),
  private.buzon_difundir(uuid[], text, jsonb), private.buzon_mis_difusiones(), private.familia_difusiones(),
  private.familia_difusion_leer(uuid, boolean), private.familia_difusiones_no_leidas(),
  private.buzon_plantilla_guardar(text, text, text, text, text, boolean), private.buzon_plantilla_activar(text, boolean)
  to authenticated;

-- ============ Funciones públicas (rpc; security invoker) ============

create or replace function public.buzon_plantillas_disponibles()
returns table (codigo text, categoria text, alcance text, cualquier_docente boolean, version_id uuid, version int,
               asunto text, cuerpo text, campos text[])
language sql stable security invoker set search_path = '' as $$ select * from private.buzon_plantillas_disponibles() $$;
create or replace function public.buzon_escribir_plantilla(p_estudiante uuid, p_codigo text, p_variables jsonb, p_hilo uuid default null)
returns uuid
language sql security invoker set search_path = '' as $$ select private.buzon_escribir_plantilla(p_estudiante, p_codigo, p_variables, p_hilo) $$;
create or replace function public.buzon_difundir(p_secciones uuid[], p_codigo text, p_variables jsonb)
returns jsonb
language sql security invoker set search_path = '' as $$ select private.buzon_difundir(p_secciones, p_codigo, p_variables) $$;
create or replace function public.buzon_mis_difusiones()
returns table (id uuid, codigo text, asunto text, secciones text, creado_en timestamptz, total int, leidos int, recibidos int)
language sql stable security invoker set search_path = '' as $$ select * from private.buzon_mis_difusiones() $$;
create or replace function public.familia_difusiones()
returns table (id uuid, asunto text, cuerpo text, docente text, estudiante text, creado_en timestamptz,
               leido_en timestamptz, recibido_en timestamptz)
language sql stable security invoker set search_path = '' as $$ select * from private.familia_difusiones() $$;
create or replace function public.familia_difusion_leer(p_destino uuid, p_recibido boolean default false)
returns void
language sql security invoker set search_path = '' as $$ select private.familia_difusion_leer(p_destino, p_recibido) $$;
create or replace function public.familia_difusiones_no_leidas()
returns int
language sql stable security invoker set search_path = '' as $$ select private.familia_difusiones_no_leidas() $$;
create or replace function public.buzon_plantilla_guardar(p_codigo text, p_categoria text, p_alcance text,
  p_asunto text, p_cuerpo text, p_cualquier_docente boolean default false)
returns uuid
language sql security invoker set search_path = '' as $$
  select private.buzon_plantilla_guardar(p_codigo, p_categoria, p_alcance, p_asunto, p_cuerpo, p_cualquier_docente) $$;
create or replace function public.buzon_plantilla_activar(p_codigo text, p_activa boolean)
returns void
language sql security invoker set search_path = '' as $$ select private.buzon_plantilla_activar(p_codigo, p_activa) $$;

revoke all on function public.buzon_plantillas_disponibles(), public.buzon_escribir_plantilla(uuid, text, jsonb, uuid),
  public.buzon_difundir(uuid[], text, jsonb), public.buzon_mis_difusiones(), public.familia_difusiones(),
  public.familia_difusion_leer(uuid, boolean), public.familia_difusiones_no_leidas(),
  public.buzon_plantilla_guardar(text, text, text, text, text, boolean), public.buzon_plantilla_activar(text, boolean)
  from public, anon;
grant execute on function public.buzon_plantillas_disponibles(), public.buzon_escribir_plantilla(uuid, text, jsonb, uuid),
  public.buzon_difundir(uuid[], text, jsonb), public.buzon_mis_difusiones(), public.familia_difusiones(),
  public.familia_difusion_leer(uuid, boolean), public.familia_difusiones_no_leidas(),
  public.buzon_plantilla_guardar(text, text, text, text, text, boolean), public.buzon_plantilla_activar(text, boolean)
  to authenticated;

-- ============ RLS (solo lectura; por conjunto) ============

alter table public.buzon_plantillas enable row level security;
alter table public.buzon_plantilla_versiones enable row level security;
alter table public.buzon_difusiones enable row level security;
alter table public.buzon_difusion_secciones enable row level security;
alter table public.buzon_difusion_destinos enable row level security;

create policy "plantillas: catálogo y mi colegio" on public.buzon_plantillas for select to authenticated
  using (institucion_id is null or institucion_id = (select private.mi_institucion_id()));
create policy "versiones: catálogo y mi colegio" on public.buzon_plantilla_versiones for select to authenticated
  using (institucion_id is null or institucion_id = (select private.mi_institucion_id()));
-- Como el buzón (decisión 5): la difusión la ve el docente que la envió; cada familia, solo su fila.
create policy "difusiones: el docente que envió" on public.buzon_difusiones for select to authenticated
  using (docente_id = (select private.mi_docente_id()));
create policy "secciones de mis difusiones" on public.buzon_difusion_secciones for select to authenticated
  using (difusion_id in (select d.id from public.buzon_difusiones d where d.docente_id = (select private.mi_docente_id())));
create policy "destinos: la familia o el docente que envió" on public.buzon_difusion_destinos for select to authenticated
  using (encargado_id = (select private.mi_encargado_id())
         or difusion_id in (select d.id from public.buzon_difusiones d where d.docente_id = (select private.mi_docente_id())));

revoke all on public.buzon_plantillas, public.buzon_plantilla_versiones, public.buzon_difusiones,
  public.buzon_difusion_secciones, public.buzon_difusion_destinos from anon, authenticated;
grant select on public.buzon_plantillas, public.buzon_plantilla_versiones, public.buzon_difusiones,
  public.buzon_difusion_secciones, public.buzon_difusion_destinos to authenticated;
