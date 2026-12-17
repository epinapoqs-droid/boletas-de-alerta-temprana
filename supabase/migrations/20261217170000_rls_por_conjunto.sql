-- Rendimiento de RLS (encontrado con pruebas de carga del 17/12/2026).
-- Antes, las políticas de lectura llamaban a private.puedo_ver_seccion(fila.seccion_id) FILA POR FILA:
-- con ~570 boletas la lista del admin tardaba ~556 ms y la de un docente ~107 ms, y con ~470 personas
-- a la vez Supabase gratis colapsaba. Ahora la lista de secciones visibles se calcula UNA vez por consulta
-- y se filtra con «in (...)». Mismo alcance: comprobado con huellas md5 de lo que ve cada uno de los
-- 25 docentes de prueba en secciones, matrículas, boletas, estudiantes y alertas (0 diferencias).
-- Solo cambian políticas de LECTURA (y la de alertas, que es ALL con la misma condición).
-- Las de crear/actualizar y las funciones puedo_ver_* siguen igual.

-- Secciones que ve el usuario actual: admin = todas las de su colegio; docente = guía o asignado.
create or replace function private.mis_secciones() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.secciones s
  join public.docentes d on d.institucion_id = s.institucion_id
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
    and (d.es_admin
         or s.docente_guia_id = d.id
         or exists (select 1 from public.docente_seccion ds where ds.seccion_id = s.id and ds.docente_id = d.id))
$$;

-- Colegios donde el usuario actual es administrador activo.
create or replace function private.colegios_que_administro() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select d.institucion_id from public.docentes d
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active' and d.es_admin
$$;

revoke all on function private.mis_secciones(), private.colegios_que_administro() from public, anon;
grant execute on function private.mis_secciones(), private.colegios_que_administro() to authenticated;

alter policy "secciones lectura" on public.secciones
  using (id in (select private.mis_secciones()));
alter policy "matriculas lectura" on public.matriculas
  using (seccion_id in (select private.mis_secciones()));
alter policy "boletas lectura" on public.boletas
  using (seccion_id in (select private.mis_secciones()));
alter policy "alertas por boleta" on public.boleta_alertas
  using (boleta_id in (select b.id from public.boletas b where b.seccion_id in (select private.mis_secciones())));
-- Admin: todos los estudiantes de su colegio (aunque no tengan matrícula vigente), igual que antes.
alter policy "estudiantes lectura" on public.estudiantes
  using (institucion_id in (select private.colegios_que_administro())
         or id in (select m.estudiante_id from public.matriculas m
                   where m.vigente and m.seccion_id in (select private.mis_secciones())));
