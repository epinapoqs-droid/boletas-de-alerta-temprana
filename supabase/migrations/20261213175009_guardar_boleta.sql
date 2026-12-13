-- Paso 4 (app web): guardar una boleta completa en una sola transacción, y observaciones del estudiante.
--
-- public.guardar_boleta(p_id, p):
--   - p_id null  → crea la boleta; si no, la actualiza y reemplaza alertas, acciones y contactos.
--   - p (jsonb): estudiante_id, seccion_id, fecha_registro, estado, observaciones, fecha_activacion,
--     fecha_cierre, alertas [int], acciones [{accion, fecha_inicio, fecha_final, responsable,
--     observaciones, institucion_referida}], contactos [{fecha, via_contacto, persona_contactada, comentarios}].
--   - security invoker: corre con los permisos del docente, así que RLS decide qué puede guardar.
--   - Fechas vacías ('') → null.

alter table public.estudiantes add column if not exists observaciones text not null default ''
  check (char_length(observaciones) <= 1000);

create or replace function public.guardar_boleta(p_id uuid, p jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id   uuid;
  v_doc  uuid;
  v_inst uuid;
begin
  select d.id, d.institucion_id into v_doc, v_inst
    from public.docentes d
   where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
   limit 1;
  if v_doc is null then
    raise exception 'Tu correo no está registrado como docente activo.' using errcode = '42501';
  end if;

  if p_id is null then
    insert into public.boletas (institucion_id, estudiante_id, seccion_id, fecha_registro, estado,
                                observaciones, fecha_activacion, fecha_cierre, creado_por)
    values (v_inst,
            (p->>'estudiante_id')::uuid,
            (p->>'seccion_id')::uuid,
            coalesce(nullif(p->>'fecha_registro', '')::date, current_date),
            coalesce(nullif(p->>'estado', ''), 'Activada'),
            coalesce(p->>'observaciones', ''),
            nullif(p->>'fecha_activacion', '')::date,
            nullif(p->>'fecha_cierre', '')::date,
            v_doc)
    returning id into v_id;
  else
    update public.boletas set
      estudiante_id    = (p->>'estudiante_id')::uuid,
      seccion_id       = (p->>'seccion_id')::uuid,
      fecha_registro   = coalesce(nullif(p->>'fecha_registro', '')::date, fecha_registro),
      estado           = coalesce(nullif(p->>'estado', ''), estado),
      observaciones    = coalesce(p->>'observaciones', ''),
      fecha_activacion = nullif(p->>'fecha_activacion', '')::date,
      fecha_cierre     = nullif(p->>'fecha_cierre', '')::date
    where id = p_id
    returning id into v_id;
    if v_id is null then
      raise exception 'No encontré esa boleta o no tienes permiso para editarla.' using errcode = 'P0002';
    end if;
    delete from public.boleta_alertas    where boleta_id = v_id;
    delete from public.plan_acciones     where boleta_id = v_id;
    delete from public.contactos_familia where boleta_id = v_id;
  end if;

  insert into public.boleta_alertas (boleta_id, codigo)
  select v_id, x::int from jsonb_array_elements_text(coalesce(p->'alertas', '[]'::jsonb)) as t(x)
  on conflict do nothing;

  insert into public.plan_acciones (boleta_id, orden, accion, fecha_inicio, fecha_final, responsable, observaciones, institucion_referida)
  select v_id, (o - 1)::int,
         coalesce(e->>'accion', ''),
         nullif(e->>'fecha_inicio', '')::date,
         nullif(e->>'fecha_final', '')::date,
         coalesce(e->>'responsable', ''),
         coalesce(e->>'observaciones', ''),
         coalesce(e->>'institucion_referida', '')
    from jsonb_array_elements(coalesce(p->'acciones', '[]'::jsonb)) with ordinality as t(e, o);

  insert into public.contactos_familia (boleta_id, orden, fecha, via_contacto, persona_contactada, comentarios)
  select v_id, (o - 1)::int,
         nullif(e->>'fecha', '')::date,
         coalesce(e->>'via_contacto', ''),
         coalesce(e->>'persona_contactada', ''),
         coalesce(e->>'comentarios', '')
    from jsonb_array_elements(coalesce(p->'contactos', '[]'::jsonb)) with ordinality as t(e, o);

  return v_id;
end
$$;

revoke all on function public.guardar_boleta(uuid, jsonb) from public, anon;
grant execute on function public.guardar_boleta(uuid, jsonb) to authenticated;
