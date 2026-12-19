-- Panel de soporte, fases 4 y 5 (decisión del usuario, 19/12/2026: «hagamos todo de una vez»).
--
-- Fase 4: los docentes ya no eligen sus secciones ni sus materias; se las asignan el administrador, los
-- auxiliares y el personal administrativo desde el panel de soporte (soporte_asignar_*). elegir_seccion
-- y asignar_materia siguen existiendo, pero solo las puede usar el personal de soporte (para sí mismo).
-- Nada se borra: las secciones y materias que cada docente ya tenía se quedan como están.
-- Fase 5: el respaldo completo incluye soporte_secciones (las columnas nuevas ya viajaban con to_jsonb).

-- ¿El usuario actual es administrador, auxiliar o administrativo activo?
create or replace function private.soy_soporte()
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.docentes d
                  where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
                    and (d.es_admin or d.es_auxiliar or d.tipo_personal = 'administrativo'))
$$;
revoke all on function private.soy_soporte() from public, anon;
grant execute on function private.soy_soporte() to authenticated;

-- ============ Fase 4: elegir secciones, solo soporte ============
create or replace function private.elegir_seccion(p_seccion uuid, p_elegir boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.soy_soporte() then
    raise exception 'Tus secciones las asigna soporte (administración, auxiliares o personal administrativo). Pídeles la que falte.' using errcode = '42501';
  end if;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst and s.estado = 'active';
  if not found then raise exception 'No encontré esa sección en tu colegio.' using errcode = 'P0002'; end if;
  if p_elegir then
    insert into public.docente_seccion (docente_id, seccion_id, rol, asignado_por) values (v_doc, p_seccion, 'docente', v_doc)
    on conflict (docente_id, seccion_id) do nothing;
  else
    if exists (select 1 from public.secciones s where s.id = p_seccion and s.docente_guia_id = v_doc)
       or exists (select 1 from public.docente_seccion ds where ds.seccion_id = p_seccion and ds.docente_id = v_doc and ds.rol = 'guia') then
      raise exception 'Eres el docente guía de esta sección; eso solo lo cambia el administrador.' using errcode = 'P0001';
    end if;
    delete from public.docente_seccion where docente_id = v_doc and seccion_id = p_seccion and rol <> 'guia';
  end if;
end $$;

-- ============ Fase 4: tomar materias, solo soporte ============
create or replace function private.asignar_materia(p_seccion uuid, p_materia uuid, p_asignar boolean)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_id uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  if not private.soy_soporte() then
    raise exception 'Tus materias las asigna soporte (administración, auxiliares o personal administrativo). Pídeles la que falte.' using errcode = '42501';
  end if;
  if not private.puedo_ver_seccion(p_seccion) then
    raise exception 'Primero marca esa sección como tuya en «Secciones».' using errcode = '42501';
  end if;
  perform 1 from public.materias m where m.id = p_materia and m.institucion_id = v_inst and m.activo;
  if not found then raise exception 'No encontré esa materia en tu colegio.' using errcode = 'P0002'; end if;
  if p_asignar then
    insert into public.asignaciones (institucion_id, docente_id, seccion_id, materia_id, activa, asignado_por)
    values (v_inst, v_doc, p_seccion, p_materia, true, v_doc)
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

-- ============ Fase 5: respaldo completo con soporte_secciones ============
-- (Misma función que en 20261217203508_mensajes_predeterminados_y_difusion.sql, con una tabla más.)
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
      'soporte_secciones',      (select coalesce(jsonb_agg(to_jsonb(t) order by t.creado_en), '[]') from public.soporte_secciones t where t.institucion_id = v_inst),
      'faltas_reac',        (select coalesce(jsonb_agg(to_jsonb(t) order by t.orden), '[]') from public.faltas_reac t),
      'ato_indicadores',    (select coalesce(jsonb_agg(to_jsonb(t) order by t.codigo), '[]') from public.ato_indicadores t)
    )
  )::text;
  insert into public.respaldos_descargas (institucion_id, docente_id, bytes, sha256)
  values (v_inst, v_doc, octet_length(v_txt), encode(sha256(convert_to(v_txt, 'UTF8')), 'hex'));
  return v_txt;
end $$;
