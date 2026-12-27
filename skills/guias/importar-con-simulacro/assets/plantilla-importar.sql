-- Plantilla: carga de un archivo JSON con simulacro, repetible y sin duplicar.
-- Se apoya en private.mi_organizacion() y private.orgs_que_administro() (skill supabase-permisos-por-rol).
-- Cambiar «articulos» por la tabla del proyecto.

create table public.articulos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones(id),
  codigo text not null check (char_length(codigo) between 1 and 60),
  nombre text not null check (char_length(nombre) between 1 and 200),
  unique (organizacion_id, codigo));                 -- la llave que evita duplicados
alter table public.articulos enable row level security;
create policy "articulos lectura" on public.articulos for select to authenticated
  using (organizacion_id = (select private.mi_organizacion()));
revoke all on public.articulos from anon, authenticated;
grant select on public.articulos to authenticated;   -- se escribe solo por la función

create or replace function private.importar_articulos(p jsonb, p_aplicar boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid; x jsonb; v_cod text; v_nom text; v_actual text; v_fila int := 0;
  nuevos int := 0; cambiados int := 0; iguales int := 0; rechazados jsonb := '[]'; r jsonb;
begin
  -- 1. Permiso: la organización sale de la sesión, NUNCA del archivo.
  select private.mi_organizacion() into v_org;
  if v_org is null or v_org not in (select private.orgs_que_administro()) then
    raise exception 'Solo un administrador puede cargar este archivo.' using errcode = '42501';
  end if;
  -- 2. Formato del archivo completo, antes de tocar nada.
  if coalesce(p->>'version', '') <> '1.0' or jsonb_typeof(p->'articulos') is distinct from 'array' then
    raise exception 'El archivo no tiene el formato esperado (versión 1.0).' using errcode = 'P0001';
  end if;

  begin  -- bloque que el simulacro deshace
    for x in select * from jsonb_array_elements(p->'articulos') loop
      v_fila := v_fila + 1;
      v_cod := trim(coalesce(x->>'codigo', '')); v_nom := trim(coalesce(x->>'nombre', ''));
      if v_cod = '' or v_nom = '' or char_length(v_cod) > 60 or char_length(v_nom) > 200 then
        rechazados := rechazados || jsonb_build_object('fila', v_fila, 'motivo', 'Falta el código o el nombre, o es muy largo.');
        continue;
      end if;
      select a.nombre into v_actual from public.articulos a where a.organizacion_id = v_org and a.codigo = v_cod;
      if not found then
        insert into public.articulos (organizacion_id, codigo, nombre) values (v_org, v_cod, v_nom); nuevos := nuevos + 1;
      elsif v_actual is distinct from v_nom then
        update public.articulos set nombre = v_nom where organizacion_id = v_org and codigo = v_cod; cambiados := cambiados + 1;
      else iguales := iguales + 1;
      end if;
    end loop;
    r := jsonb_build_object('aplicado', p_aplicar, 'nuevos', nuevos, 'cambiados', cambiados, 'iguales', iguales, 'rechazados', rechazados);
    if not p_aplicar then raise exception 'simulacro' using errcode = 'ZS001'; end if;
  exception when sqlstate 'ZS001' then
    null;   -- la base vuelve a como estaba; la variable r conserva el resumen
  end;
  return r;
end $$;
create or replace function public.importar_articulos(p jsonb, p_aplicar boolean default false)
returns jsonb language sql security invoker set search_path = '' as $$ select private.importar_articulos(p, p_aplicar) $$;
revoke all on function private.importar_articulos(jsonb, boolean), public.importar_articulos(jsonb, boolean) from public, anon;
grant execute on function private.importar_articulos(jsonb, boolean), public.importar_articulos(jsonb, boolean) to authenticated;
