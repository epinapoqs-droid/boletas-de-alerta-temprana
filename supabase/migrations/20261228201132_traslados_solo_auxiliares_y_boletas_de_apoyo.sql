-- Decisiones del usuario (2026-12-28):
--   1. Mover estudiantes de sección es solo de los auxiliares y la administración (antes, cualquier docente).
--   2. Los docentes de apoyo también ven las boletas ATO de todo el colegio, solo para consultar y descargar.
--      Las incidencias de conducta no las ven.

-- Igual que antes, con la comprobación de quién mueve.
create or replace function private.trasladar_estudiante(p_estudiante uuid, p_seccion uuid, p_motivo text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_doc uuid; v_inst uuid; v_admin boolean;
  v_dest public.secciones%rowtype;
  v_actual public.matriculas%rowtype;
  v_nueva uuid;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'Solo los auxiliares y la administración tienen permiso para mover estudiantes de sección.' using errcode = '42501';
  end if;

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

-- Boletas completas de una sección, o una sola por id. No incluye las eliminadas.
-- Misma forma que lee lib/boleta-detalle.ts, para usar la misma exportación a Excel.
create or replace function private.apoyo_boletas(p_seccion uuid default null, p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid := private.apoyo_actual();
begin
  if p_seccion is null and p_id is null then raise exception 'Elige una sección.' using errcode = 'P0001'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'estudiante_id', b.estudiante_id, 'fecha_registro', b.fecha_registro, 'estado', b.estado, 'observaciones', b.observaciones,
      'fecha_activacion', b.fecha_activacion, 'fecha_cierre', b.fecha_cierre,
      'estudiantes', jsonb_build_object('nombre', e.nombre, 'apellido1', e.apellido1, 'apellido2', e.apellido2, 'id_externo', e.id_externo, 'cedula', e.cedula,
        'telefono', e.telefono, 'fecha_nacimiento', e.fecha_nacimiento, 'encargado_nombre', e.encargado_nombre, 'encargado_telefono', e.encargado_telefono),
      'secciones', jsonb_build_object('id', s.id, 'nombre', s.nombre, 'niveles', jsonb_build_object('nombre', n.nombre), 'anios_lectivos', jsonb_build_object('anio', al.anio)),
      'boleta_alertas', (select coalesce(jsonb_agg(jsonb_build_object('codigo', a.codigo)), '[]') from public.boleta_alertas a where a.boleta_id = b.id),
      'plan_acciones', (select coalesce(jsonb_agg(to_jsonb(p) - 'id' - 'boleta_id'), '[]') from public.plan_acciones p where p.boleta_id = b.id),
      'contactos_familia', (select coalesce(jsonb_agg(to_jsonb(c) - 'id' - 'boleta_id'), '[]') from public.contactos_familia c where c.boleta_id = b.id))
      order by b.fecha_registro desc, e.apellido1, e.nombre), '[]')
    from public.boletas b
    join public.estudiantes e on e.id = b.estudiante_id
    join public.secciones s on s.id = b.seccion_id
    left join public.niveles n on n.id = s.nivel_id
    left join public.anios_lectivos al on al.id = s.anio_lectivo_id
   where b.institucion_id = v_inst and b.estado <> 'Eliminada'
     and (p_seccion is null or b.seccion_id = p_seccion) and (p_id is null or b.id = p_id));
end $$;
create or replace function public.apoyo_boletas(p_seccion uuid default null, p_id uuid default null) returns jsonb
  language sql stable security invoker set search_path = '' as $$ select private.apoyo_boletas(p_seccion, p_id) $$;
revoke all on function private.apoyo_boletas(uuid, uuid), public.apoyo_boletas(uuid, uuid) from public, anon;
grant execute on function private.apoyo_boletas(uuid, uuid), public.apoyo_boletas(uuid, uuid) to authenticated;
