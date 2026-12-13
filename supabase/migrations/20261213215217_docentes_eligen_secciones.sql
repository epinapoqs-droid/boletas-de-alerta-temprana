-- Cada docente elige sus secciones desde la pestaña "Secciones" (decisión del usuario, 2026-12-13).
--
-- - El docente ve la lista de todas las secciones activas de su colegio (nombre, nivel, guía y cuántos
--   estudiantes tienen; nada de datos de estudiantes) y marca las que atiende.
-- - Marcar crea una fila en docente_seccion con rol 'docente'; desde ese momento RLS le deja ver esa
--   sección, sus estudiantes y sus boletas, y hacer boletas ahí.
-- - Desmarcar borra solo esa fila. La sección de la que es GUÍA (viene de la base escolar o del
--   administrador) no la puede quitar desde aquí.
-- - La base escolar (importar_base) y el administrador siguen poniendo al guía de cada sección.

create or replace function private.secciones_para_elegir()
returns table (id uuid, nombre text, nivel text, nivel_orden int, guia text, estudiantes int, mia boolean, soy_guia boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  return query
    select s.id, s.nombre, coalesce(n.nombre, ''), coalesce(n.orden, 0),
           coalesce(g.nombre_completo, ''),
           (select count(*)::int from public.matriculas m where m.seccion_id = s.id and m.vigente),
           (s.docente_guia_id = v_doc or exists (select 1 from public.docente_seccion ds where ds.seccion_id = s.id and ds.docente_id = v_doc)),
           (s.docente_guia_id = v_doc or exists (select 1 from public.docente_seccion ds where ds.seccion_id = s.id and ds.docente_id = v_doc and ds.rol = 'guia'))
      from public.secciones s
      left join public.niveles n on n.id = s.nivel_id
      left join public.docentes g on g.id = s.docente_guia_id
     where s.institucion_id = v_inst and s.estado = 'active'
     order by coalesce(n.orden, 0), s.nombre;
end $$;

create or replace function private.elegir_seccion(p_seccion uuid, p_elegir boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid;
begin
  select x.docente_id, x.institucion_id into v_doc, v_inst from private.docente_actual() x;
  perform 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst and s.estado = 'active';
  if not found then raise exception 'No encontré esa sección en tu colegio.' using errcode = 'P0002'; end if;
  if p_elegir then
    insert into public.docente_seccion (docente_id, seccion_id, rol) values (v_doc, p_seccion, 'docente')
    on conflict (docente_id, seccion_id) do nothing;
  else
    if exists (select 1 from public.secciones s where s.id = p_seccion and s.docente_guia_id = v_doc)
       or exists (select 1 from public.docente_seccion ds where ds.seccion_id = p_seccion and ds.docente_id = v_doc and ds.rol = 'guia') then
      raise exception 'Eres el docente guía de esta sección; eso solo lo cambia el administrador.' using errcode = 'P0001';
    end if;
    delete from public.docente_seccion where docente_id = v_doc and seccion_id = p_seccion and rol <> 'guia';
  end if;
end $$;

revoke all on function private.secciones_para_elegir(), private.elegir_seccion(uuid, boolean) from public, anon;
grant execute on function private.secciones_para_elegir(), private.elegir_seccion(uuid, boolean) to authenticated;

create or replace function public.secciones_para_elegir()
returns table (id uuid, nombre text, nivel text, nivel_orden int, guia text, estudiantes int, mia boolean, soy_guia boolean)
language sql stable security invoker set search_path = '' as $$ select * from private.secciones_para_elegir() $$;

create or replace function public.elegir_seccion(p_seccion uuid, p_elegir boolean)
returns void
language sql security invoker set search_path = '' as $$ select private.elegir_seccion(p_seccion, p_elegir) $$;

revoke all on function public.secciones_para_elegir(), public.elegir_seccion(uuid, boolean) from public, anon;
grant execute on function public.secciones_para_elegir(), public.elegir_seccion(uuid, boolean) to authenticated;
