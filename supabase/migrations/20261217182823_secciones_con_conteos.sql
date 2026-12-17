-- Etapa 2 del plan de rendimiento (17/12/2026): /api/sections bajaba TODAS las matrículas vigentes y
-- TODAS las boletas visibles solo para contarlas en la app. Ahora la base devuelve cada sección con sus
-- conteos ya hechos. security invoker: corre con los permisos (RLS) de quien la llama, así cada uno ve
-- y cuenta exactamente lo mismo que antes (sus secciones, sus matrículas vigentes, sus boletas no eliminadas).
create or replace function public.secciones_con_conteos()
returns table (id uuid, nombre text, id_externo text, nivel text, nivel_orden integer, anio integer,
               estudiantes integer, boletas integer)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.nombre, s.id_externo, n.nombre, n.orden, a.anio,
         (select count(*)::int from public.matriculas m where m.seccion_id = s.id and m.vigente),
         (select count(*)::int from public.boletas b where b.seccion_id = s.id and b.estado <> 'Eliminada')
  from public.secciones s
  left join public.niveles n on n.id = s.nivel_id
  left join public.anios_lectivos a on a.id = s.anio_lectivo_id
  order by s.id_externo
$$;
revoke all on function public.secciones_con_conteos() from public, anon;
grant execute on function public.secciones_con_conteos() to authenticated;
