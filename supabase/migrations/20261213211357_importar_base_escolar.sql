-- Carga de la base escolar JSON 1.0.0 (la que exporta el Registro Académico MEP) a Supabase (2026-12-13).
--
-- Lógica copiada de academic-register/app/api/sections/import-base/route.ts y lib/base-escolar.ts:
--   - Colegio: se reconoce por el código MEP (el relleno "0000" no cuenta) o por el nombre.
--   - Estudiante: se reconoce por su código del Registro, luego por cédula, y si no tiene cédula por
--     apellidos + nombre sin tildes. Si ya existe no se duplica.
--   - Si el estudiante ya tiene matrícula vigente en otra sección (lo trasladó un docente en la web),
--     gana la web y se avisa en el resumen (igual que "keptTransferred" en el Registro).
--   - Boletas ATO: se cargan una sola vez (por su id del Registro).
-- Decisiones del usuario (2026-12-13):
--   - La primera carga real borra los datos ficticios del colegio de prueba (COL-PRUEBA-001) y el colegio
--     toma el nombre y código del archivo. Los docentes y sus cuentas se quedan.
--   - Docente guía que no coincide por correo (ni por nombre) con uno existente: se crea sin cuenta.
--     Los docentes del archivo que no son guía de ninguna sección y no coinciden se ignoran.
-- Solo el administrador. El archivo va del navegador del admin directo a Supabase (rpc), nunca a GitHub.
-- p_aplicar = false → simulacro: hace todo dentro de un bloque y lo deshace; devuelve el mismo resumen.

alter table public.instituciones add column if not exists codigo_mep text not null default '';

create or replace function private.norm(t text)
returns text language sql immutable set search_path = '' as $$
  select lower(translate(regexp_replace(trim(coalesce(t, '')), '\s+', ' ', 'g'),
                         'ÁÉÍÓÚÜÑáéíóúüñ', 'AEIOUUNaeiouun'))
$$;

create or replace function private.fecha(t text)
returns date language plpgsql immutable set search_path = '' as $$
begin
  if t is null or t !~ '^\d{4}-\d{2}-\d{2}' then return null; end if;
  return left(t, 10)::date;
exception when others then return null;
end $$;

create or replace function private.importar_base(p jsonb, p_aplicar boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_admin boolean; v_puede boolean;
  v_i public.instituciones%rowtype;
  r jsonb := '{}'::jsonb;
  v_code text; v_es_prueba boolean; v_archivo_prueba boolean;
  x jsonb; y jsonb; v_id uuid; v_id2 uuid; v_n int; v_ext text; v_txt text; v_key text;
  v_anio uuid; v_nivel uuid; v_guia uuid; v_sec uuid; v_est uuid;
  n_anios int := 0; n_niveles int := 0;
  n_doc_correo int := 0; n_doc_nombre int := 0; n_doc_codigo int := 0; n_doc_creados int := 0; n_doc_ignorados int := 0; l_doc_creados jsonb := '[]';
  n_sec_nuevas int := 0; n_sec_act int := 0; n_sec_sin_guia int := 0;
  n_est_nuevos int := 0; n_est_exist int := 0;
  n_mat_nuevas int := 0; n_mat_iguales int := 0; n_mat_conf int := 0; l_conf jsonb := '[]';
  n_ato_nuevas int := 0; n_ato_ya int := 0; n_ato_sin int := 0;
  b_sec int := 0; b_est int := 0; b_bol int := 0;
  v_guias text[];
begin
  select x2.docente_id, x2.institucion_id, x2.es_admin, x2.puede_crear into v_doc, v_inst, v_admin, v_puede from private.docente_actual() x2;
  if not v_admin then raise exception 'Solo el administrador del colegio puede cargar la base escolar.' using errcode = '42501'; end if;
  if coalesce(p->>'schemaVersion', '') <> '1.0.0' then raise exception 'El archivo no es una base escolar versión 1.0.0.' using errcode = 'P0001'; end if;
  if jsonb_typeof(p->'sections') <> 'array' or jsonb_typeof(p->'students') <> 'array' or jsonb_typeof(p->'enrollments') <> 'array'
     or jsonb_typeof(p->'academicYears') <> 'array' or jsonb_typeof(p->'grades') <> 'array' then
    raise exception 'Al archivo le faltan partes del machote (años, niveles, secciones, estudiantes o matrículas).' using errcode = 'P0001';
  end if;

  begin  -- bloque que el simulacro deshace
    select * into v_i from public.instituciones where id = v_inst;
    v_es_prueba := v_i.id_externo = 'COL-PRUEBA-001';
    v_archivo_prueba := coalesce(p#>>'{metadata,source}', '') = 'datos-de-prueba';
    v_code := regexp_replace(coalesce(p#>>'{institution,institutionalCode}', ''), '\s', '', 'g');
    if v_code ~ '^0*$' then v_code := ''; end if;

    if v_es_prueba and not v_archivo_prueba then
      -- Primera carga real: se borran los datos ficticios y el colegio toma los datos del archivo.
      select count(*) into b_bol from public.boletas where institucion_id = v_inst;
      select count(*) into b_sec from public.secciones where institucion_id = v_inst;
      select count(*) into b_est from public.estudiantes where institucion_id = v_inst;
      delete from public.boletas where institucion_id = v_inst;
      delete from public.matriculas where institucion_id = v_inst;
      delete from public.docente_seccion ds using public.secciones s where s.id = ds.seccion_id and s.institucion_id = v_inst;
      delete from public.secciones where institucion_id = v_inst;
      delete from public.estudiantes where institucion_id = v_inst;
      delete from public.niveles where institucion_id = v_inst;
      delete from public.anios_lectivos where institucion_id = v_inst;
      update public.instituciones set
        id_externo = coalesce(nullif(trim(p#>>'{institution,id}'), ''), id_externo),
        nombre = coalesce(nullif(trim(p#>>'{institution,name}'), ''), nombre),
        codigo_mep = v_code,
        tipo = coalesce(p#>>'{institution,type}', tipo),
        direccion_regional = coalesce(p#>>'{institution,regionalDirectorate}', direccion_regional),
        circuito = coalesce(p#>>'{institution,circuit}', circuito),
        provincia = coalesce(p#>>'{institution,province}', provincia),
        canton = coalesce(p#>>'{institution,canton}', canton),
        telefono = coalesce(p#>>'{institution,phone}', telefono),
        correo = coalesce(p#>>'{institution,email}', correo)
      where id = v_inst;
      r := r || jsonb_build_object('colegio', jsonb_build_object('accion', 'reemplaza_prueba', 'nombre', p#>>'{institution,name}', 'codigo', v_code),
                                   'borrados_prueba', jsonb_build_object('secciones', b_sec, 'estudiantes', b_est, 'boletas', b_bol));
    elsif not v_es_prueba then
      if v_code <> '' and v_i.codigo_mep <> '' and v_code <> v_i.codigo_mep then
        raise exception 'El código del colegio en el archivo (%) no coincide con el de este colegio (%).', v_code, v_i.codigo_mep using errcode = 'P0001';
      end if;
      if not (v_code <> '' and v_code = v_i.codigo_mep) and private.norm(p#>>'{institution,name}') <> private.norm(v_i.nombre) then
        raise exception 'El archivo es de “%” y este colegio es “%”.', p#>>'{institution,name}', v_i.nombre using errcode = 'P0001';
      end if;
      if v_i.codigo_mep = '' and v_code <> '' then update public.instituciones set codigo_mep = v_code where id = v_inst; end if;
      r := r || jsonb_build_object('colegio', jsonb_build_object('accion', 'coincide', 'nombre', v_i.nombre, 'codigo', v_code));
    else
      r := r || jsonb_build_object('colegio', jsonb_build_object('accion', 'prueba', 'nombre', v_i.nombre, 'codigo', v_code));
    end if;

    -- Años lectivos y niveles
    for x in select * from jsonb_array_elements(p->'academicYears') loop
      insert into public.anios_lectivos (institucion_id, id_externo, anio, nombre, fecha_inicio, fecha_fin, estado)
      values (v_inst, x->>'id', (x->>'year')::int, coalesce(x->>'name', 'Curso lectivo ' || (x->>'year')),
              private.fecha(x->>'startDate'), private.fecha(x->>'endDate'), coalesce(x->>'status', 'active'))
      on conflict (institucion_id, id_externo) do update set anio = excluded.anio, nombre = excluded.nombre,
        fecha_inicio = coalesce(excluded.fecha_inicio, public.anios_lectivos.fecha_inicio), fecha_fin = coalesce(excluded.fecha_fin, public.anios_lectivos.fecha_fin)
      returning (xmax = 0)::int into v_n;
      n_anios := n_anios + v_n;
    end loop;
    for x in select * from jsonb_array_elements(p->'grades') loop
      insert into public.niveles (institucion_id, id_externo, nombre, nivel, orden, estado)
      values (v_inst, x->>'id', x->>'name', (x->>'level')::int, coalesce((x->>'order')::int, (x->>'level')::int), coalesce(x->>'status', 'active'))
      on conflict (institucion_id, id_externo) do update set nombre = excluded.nombre, nivel = excluded.nivel, orden = excluded.orden
      returning (xmax = 0)::int into v_n;
      n_niveles := n_niveles + v_n;
    end loop;

    -- Docentes: por correo, luego por nombre completo, luego por código. Los guías que no coinciden se crean sin cuenta.
    create temp table if not exists t_doc (ext text primary key, id uuid) on commit drop;
    create temp table if not exists t_sec (ext text primary key, id uuid) on commit drop;
    create temp table if not exists t_est (ext text primary key, id uuid) on commit drop;
    -- Claves de los estudiantes que ya existen (cédula sin espacios, o nombre sin tildes si no tienen cédula),
    -- con índice: así cada estudiante del archivo se busca rápido aunque el colegio tenga miles.
    create temp table if not exists t_ced (k text primary key, id uuid) on commit drop;
    create temp table if not exists t_nom (k text primary key, id uuid) on commit drop;
    truncate pg_temp.t_doc, pg_temp.t_sec, pg_temp.t_est, pg_temp.t_ced, pg_temp.t_nom;
    insert into pg_temp.t_ced select distinct on (k) k, id from (
      select upper(regexp_replace(e.cedula, '\s', '', 'g')) k, e.id from public.estudiantes e where e.institucion_id = v_inst and coalesce(e.cedula, '') <> '') z order by k, id;
    insert into pg_temp.t_nom select distinct on (k) k, id from (
      select private.norm(concat_ws(' ', e.apellido1, e.apellido2, e.nombre)) k, e.id from public.estudiantes e where e.institucion_id = v_inst and coalesce(e.cedula, '') = '') z order by k, id;
    select coalesce(array_agg(distinct s->>'guideTeacherId'), '{}') into v_guias
      from jsonb_array_elements(p->'sections') s where coalesce(s->>'guideTeacherId', '') <> '';
    for x in select * from jsonb_array_elements(coalesce(p->'teachers', '[]'::jsonb)) loop
      v_id := null;
      v_txt := lower(trim(coalesce(x->>'email', '')));
      if v_txt <> '' then
        select d.id into v_id from public.docentes d where d.institucion_id = v_inst and lower(d.correo) = v_txt;
        if v_id is not null then n_doc_correo := n_doc_correo + 1; end if;
      end if;
      if v_id is null then
        v_key := private.norm(coalesce(nullif(x->>'fullName', ''), concat_ws(' ', x->>'firstName', x->>'lastName1', x->>'lastName2')));
        select count(*), min(d.id::text)::uuid into v_n, v_id from public.docentes d where d.institucion_id = v_inst and private.norm(d.nombre_completo) = v_key;
        if v_n = 1 then n_doc_nombre := n_doc_nombre + 1; else v_id := null; end if;
      end if;
      if v_id is null then
        select d.id into v_id from public.docentes d where d.institucion_id = v_inst and d.id_externo = x->>'id';
        if v_id is not null then n_doc_codigo := n_doc_codigo + 1; end if;
      end if;
      if v_id is null and (x->>'id') = any (v_guias) then
        v_ext := x->>'id';
        if exists (select 1 from public.docentes d where d.institucion_id = v_inst and d.id_externo = v_ext) then v_ext := v_ext || '-REG'; end if;
        if v_txt = '' or exists (select 1 from public.docentes d where d.institucion_id = v_inst and lower(d.correo) = v_txt) then
          v_txt := 'sin-correo+' || lower(regexp_replace(v_ext, '[^A-Za-z0-9]', '', 'g')) || '@pendiente.invalid';
        end if;
        insert into public.docentes (institucion_id, id_externo, cedula, nombre, apellido1, apellido2, nombre_completo, correo, rol)
        values (v_inst, v_ext, coalesce(x->>'officialId', ''), coalesce(x->>'firstName', ''), coalesce(x->>'lastName1', ''), coalesce(x->>'lastName2', ''),
                coalesce(nullif(x->>'fullName', ''), concat_ws(' ', x->>'firstName', x->>'lastName1', x->>'lastName2')), v_txt, 'profesor_guia')
        returning id into v_id;
        n_doc_creados := n_doc_creados + 1;
        l_doc_creados := l_doc_creados || jsonb_build_object('nombre', coalesce(nullif(x->>'fullName', ''), concat_ws(' ', x->>'firstName', x->>'lastName1', x->>'lastName2')), 'correo', v_txt);
      end if;
      if v_id is null then n_doc_ignorados := n_doc_ignorados + 1;
      else insert into pg_temp.t_doc values (x->>'id', v_id) on conflict do nothing; end if;
    end loop;

    -- Secciones: por código del Registro, luego por nombre en el mismo año.
    for x in select * from jsonb_array_elements(p->'sections') loop
      select id into v_anio from public.anios_lectivos where institucion_id = v_inst and id_externo = x->>'academicYearId';
      select id into v_nivel from public.niveles where institucion_id = v_inst and id_externo = x->>'gradeId';
      if v_anio is null or v_nivel is null then
        raise exception 'La sección % apunta a un año o nivel que no está en el archivo.', x->>'name' using errcode = 'P0001';
      end if;
      select id into v_guia from pg_temp.t_doc where ext = x->>'guideTeacherId';
      select s.id into v_sec from public.secciones s where s.institucion_id = v_inst and s.id_externo = x->>'id';
      if v_sec is null then
        select s.id into v_sec from public.secciones s where s.institucion_id = v_inst and s.anio_lectivo_id = v_anio and private.norm(s.nombre) = private.norm(x->>'name') limit 1;
      end if;
      if v_sec is null then
        insert into public.secciones (institucion_id, anio_lectivo_id, nivel_id, id_externo, nombre, docente_guia_id, capacidad, estado)
        values (v_inst, v_anio, v_nivel, x->>'id', x->>'name', v_guia, coalesce((x->>'capacity')::int, 0), coalesce(x->>'status', 'active'))
        returning id into v_sec;
        n_sec_nuevas := n_sec_nuevas + 1;
      else
        update public.secciones set nombre = x->>'name', nivel_id = v_nivel, anio_lectivo_id = v_anio,
               docente_guia_id = coalesce(v_guia, docente_guia_id), estado = coalesce(x->>'status', estado)
         where id = v_sec;
        n_sec_act := n_sec_act + 1;
      end if;
      if v_guia is not null then
        insert into public.docente_seccion (docente_id, seccion_id, rol) values (v_guia, v_sec, 'guia') on conflict do nothing;
      else
        n_sec_sin_guia := n_sec_sin_guia + 1;
      end if;
      insert into pg_temp.t_sec values (x->>'id', v_sec) on conflict do nothing;
    end loop;

    -- Estudiantes: por código del Registro, luego por cédula o (sin cédula) por apellidos + nombre.
    for x in select * from jsonb_array_elements(p->'students') loop
      v_est := null;
      v_txt := upper(regexp_replace(coalesce(x->>'officialId', ''), '\s', '', 'g'));
      select e.id into v_est from public.estudiantes e where e.institucion_id = v_inst and e.id_externo = x->>'id';
      v_key := private.norm(concat_ws(' ', x->>'lastName1', x->>'lastName2', x->>'firstName'));
      if v_est is null and v_txt <> '' then select id into v_est from pg_temp.t_ced where k = v_txt; end if;
      if v_est is null and v_txt = '' then select id into v_est from pg_temp.t_nom where k = v_key; end if;
      if v_est is null then
        v_ext := x->>'id';
        if exists (select 1 from public.estudiantes e where e.institucion_id = v_inst and e.id_externo = v_ext) then
          v_ext := 'EST-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
        end if;
        insert into public.estudiantes (institucion_id, id_externo, cedula, nombre, apellido1, apellido2, nombre_completo, fecha_nacimiento, genero, correo, estado)
        values (v_inst, v_ext, coalesce(trim(x->>'officialId'), ''), coalesce(x->>'firstName', ''), coalesce(x->>'lastName1', ''), coalesce(x->>'lastName2', ''),
                coalesce(nullif(x->>'fullName', ''), concat_ws(' ', x->>'firstName', x->>'lastName1', x->>'lastName2')),
                private.fecha(x->>'birthDate'), coalesce(x->>'gender', ''), coalesce(x->>'email', ''), coalesce(x->>'status', 'active'))
        returning id into v_est;
        if v_txt <> '' then insert into pg_temp.t_ced values (v_txt, v_est) on conflict do nothing;
        else insert into pg_temp.t_nom values (v_key, v_est) on conflict do nothing; end if;
        n_est_nuevos := n_est_nuevos + 1;
      else
        -- Ya existe: solo se completan los datos que estén vacíos (la web no pierde correcciones).
        update public.estudiantes e set
          cedula = case when e.cedula = '' then coalesce(trim(x->>'officialId'), '') else e.cedula end,
          fecha_nacimiento = coalesce(e.fecha_nacimiento, private.fecha(x->>'birthDate')),
          genero = case when e.genero = '' then coalesce(x->>'gender', '') else e.genero end,
          correo = case when e.correo = '' then coalesce(x->>'email', '') else e.correo end
        where e.id = v_est;
        n_est_exist := n_est_exist + 1;
      end if;
      insert into pg_temp.t_est values (x->>'id', v_est) on conflict do nothing;
    end loop;

    -- Matrículas vigentes del archivo. Si la web ya tiene otra sección vigente para ese año, gana la web.
    for x in select * from jsonb_array_elements(p->'enrollments')
             where coalesce((value->>'isCurrent')::boolean, true) and lower(coalesce(value->>'status', 'active')) = 'active' loop
      select id into v_est from pg_temp.t_est where ext = x->>'studentId';
      select id into v_sec from pg_temp.t_sec where ext = x->>'sectionId';
      if v_est is null or v_sec is null then
        raise exception 'La matrícula % apunta a un estudiante o sección que no está en el archivo.', coalesce(x->>'id', x->>'studentId') using errcode = 'P0001';
      end if;
      select s.anio_lectivo_id, s.nivel_id into v_anio, v_nivel from public.secciones s where s.id = v_sec;
      select m.seccion_id into v_id from public.matriculas m where m.estudiante_id = v_est and m.anio_lectivo_id = v_anio and m.vigente;
      if v_id is null then
        v_ext := coalesce(nullif(x->>'id', ''), 'MAT-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)));
        if exists (select 1 from public.matriculas m where m.institucion_id = v_inst and m.id_externo = v_ext) then
          v_ext := 'MAT-WEB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
        end if;
        insert into public.matriculas (institucion_id, id_externo, estudiante_id, anio_lectivo_id, nivel_id, seccion_id, fecha_inicio, vigente, estado, motivo)
        values (v_inst, v_ext, v_est, v_anio, v_nivel, v_sec, private.fecha(x->>'startDate'), true, 'active', 'Base escolar');
        n_mat_nuevas := n_mat_nuevas + 1;
      elsif v_id = v_sec then
        n_mat_iguales := n_mat_iguales + 1;
      else
        n_mat_conf := n_mat_conf + 1;
        if jsonb_array_length(l_conf) < 50 then
          l_conf := l_conf || jsonb_build_object(
            'estudiante', (select e.nombre_completo from public.estudiantes e where e.id = v_est),
            'en_la_web', (select s.nombre from public.secciones s where s.id = v_id),
            'en_el_archivo', (select s.nombre from public.secciones s where s.id = v_sec));
        end if;
      end if;
    end loop;

    -- Boletas ATO del archivo: una sola vez por id. Van a la sección vigente del estudiante.
    for x in select * from jsonb_array_elements(coalesce(p#>'{modules,ato,boletas}', '[]'::jsonb)) loop
      if exists (select 1 from public.boletas b where b.institucion_id = v_inst and b.id_externo = x->>'id') then
        n_ato_ya := n_ato_ya + 1; continue;
      end if;
      select id into v_est from pg_temp.t_est where ext = x->>'studentId';
      v_sec := null;
      if v_est is not null then
        select m.seccion_id into v_sec from public.matriculas m where m.estudiante_id = v_est and m.vigente order by m.fecha_inicio desc nulls last limit 1;
        if v_sec is null then select id into v_sec from pg_temp.t_sec where ext = x->>'sectionId'; end if;
      end if;
      if v_est is null or v_sec is null then n_ato_sin := n_ato_sin + 1; continue; end if;
      insert into public.boletas (institucion_id, id_externo, estudiante_id, seccion_id, fecha_registro, estado, observaciones, fecha_activacion, fecha_cierre)
      values (v_inst, x->>'id', v_est, v_sec, coalesce(private.fecha(x->>'fechaRegistro'), current_date),
              case when x->>'estado' in ('Activada', 'En proceso', 'En espera', 'Cerrada', 'Eliminada') then x->>'estado' else 'Activada' end,
              left(coalesce(x->>'observaciones', ''), 3000), private.fecha(x->>'fechaActivacion'), private.fecha(x->>'fechaCierre'))
      returning id into v_id2;
      insert into public.boleta_alertas (boleta_id, codigo)
      select distinct v_id2, (a #>> '{}')::int from jsonb_array_elements(coalesce(x->'alertas', '[]'::jsonb)) a
       where (a #>> '{}') ~ '^\d+$' and (a #>> '{}')::int between 1 and 74;
      insert into public.plan_acciones (boleta_id, orden, accion, fecha_inicio, fecha_final, responsable, observaciones, institucion_referida)
      select v_id2, (o - 1)::int, left(coalesce(e->>'accion', ''), 500), private.fecha(e->>'fechaInicio'), private.fecha(e->>'fechaFinal'),
             coalesce(e->>'responsable', ''), coalesce(e->>'observaciones', ''), coalesce(e->>'institucionReferida', '')
        from jsonb_array_elements(coalesce(x->'acciones', '[]'::jsonb)) with ordinality t(e, o);
      insert into public.contactos_familia (boleta_id, orden, fecha, via_contacto, persona_contactada, comentarios)
      select v_id2, (o - 1)::int, private.fecha(e->>'fecha'), coalesce(e->>'viaContacto', ''), coalesce(e->>'personaContactada', ''), coalesce(e->>'comentarios', '')
        from jsonb_array_elements(coalesce(x->'contactos', '[]'::jsonb)) with ordinality t(e, o);
      n_ato_nuevas := n_ato_nuevas + 1;
    end loop;

    r := r || jsonb_build_object(
      'anios_nuevos', n_anios, 'niveles_nuevos', n_niveles,
      'docentes', jsonb_build_object('por_correo', n_doc_correo, 'por_nombre', n_doc_nombre, 'por_codigo', n_doc_codigo,
                                     'creados_sin_cuenta', n_doc_creados, 'ignorados', n_doc_ignorados, 'lista_creados', l_doc_creados),
      'secciones', jsonb_build_object('nuevas', n_sec_nuevas, 'actualizadas', n_sec_act, 'sin_guia', n_sec_sin_guia),
      'estudiantes', jsonb_build_object('nuevos', n_est_nuevos, 'ya_estaban', n_est_exist),
      'matriculas', jsonb_build_object('nuevas', n_mat_nuevas, 'iguales', n_mat_iguales, 'se_respeta_la_web', n_mat_conf, 'lista_web', l_conf),
      'boletas', jsonb_build_object('nuevas', n_ato_nuevas, 'ya_estaban', n_ato_ya, 'sin_estudiante', n_ato_sin),
      'aplicado', p_aplicar);

    if not p_aplicar then
      raise exception 'simulacro' using errcode = 'P0004';
    end if;
  exception when sqlstate 'P0004' then
    -- Simulacro: el bloque se deshizo; el resumen (variable r) se conserva.
    null;
  end;
  return r;
end $$;

revoke all on function private.norm(text), private.fecha(text), private.importar_base(jsonb, boolean) from public, anon;
grant execute on function private.norm(text), private.fecha(text), private.importar_base(jsonb, boolean) to authenticated;

create or replace function public.importar_base(p jsonb, p_aplicar boolean default false)
returns jsonb
language sql security invoker set search_path = '' as $$ select private.importar_base(p, p_aplicar) $$;
revoke all on function public.importar_base(jsonb, boolean) from public, anon;
grant execute on function public.importar_base(jsonb, boolean) to authenticated;
