-- Materias que da cada docente, antes de tener secciones (2026-12-28).
--
-- Decisión del usuario: soporte asigna secciones y materias; primero se carga qué materia da cada docente y las
-- secciones se agregan después. Esto es solo una guía para el Panel de soporte: al asignarle una sección, su materia
-- ya sale elegida. No da ningún permiso: el docente ve estudiantes y pasa lista por sus asignaciones, como siempre.
-- Guarda códigos (MAT, ESP…), que no se pueden cambiar. Al ir en «docentes», entra sola en el respaldo completo.
alter table public.docentes add column materias text[] not null default '{}' check (cardinality(materias) <= 12);

create or replace function private.soporte_materias_docentes()
returns table (docente_id uuid, materias text[])
language plpgsql stable security definer set search_path = '' as $$
declare v_inst uuid;
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  return query select d.id, d.materias from public.docentes d
    where d.institucion_id = v_inst and d.estado = 'active' and d.materias <> '{}';
end $$;

create or replace function private.soporte_fijar_materias(p_docente uuid, p_codigos text[])
returns void
language plpgsql security definer set search_path = '' as $$
declare v_inst uuid; v_cod text[];
begin
  select x.institucion_id into v_inst from private.soporte_actual() x;
  select coalesce(array_agg(distinct c order by c), '{}') into v_cod from unnest(p_codigos) c;
  if exists (select 1 from unnest(v_cod) c where not exists (
       select 1 from public.materias m where m.institucion_id = v_inst and m.codigo = c)) then
    raise exception 'Hay una materia que no existe en el colegio.' using errcode = 'P0001';
  end if;
  update public.docentes d set materias = v_cod where d.id = p_docente and d.institucion_id = v_inst and d.estado = 'active';
  if not found then raise exception 'No encontré a ese docente.' using errcode = 'P0002'; end if;
end $$;

create or replace function public.soporte_materias_docentes() returns table (docente_id uuid, materias text[])
  language sql stable security invoker set search_path = '' as $$ select * from private.soporte_materias_docentes() $$;
create or replace function public.soporte_fijar_materias(p_docente uuid, p_codigos text[]) returns void
  language sql security invoker set search_path = '' as $$ select private.soporte_fijar_materias(p_docente, p_codigos) $$;

revoke all on function private.soporte_materias_docentes(), private.soporte_fijar_materias(uuid, text[]),
  public.soporte_materias_docentes(), public.soporte_fijar_materias(uuid, text[]) from public, anon;
grant execute on function private.soporte_materias_docentes(), private.soporte_fijar_materias(uuid, text[]),
  public.soporte_materias_docentes(), public.soporte_fijar_materias(uuid, text[]) to authenticated;
