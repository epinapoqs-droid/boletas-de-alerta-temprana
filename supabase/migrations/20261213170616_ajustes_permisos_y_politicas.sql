-- Ajustes tras los avisos del asesor de Supabase (2026-12-13).
-- 1) Quitar privilegios que Supabase da por defecto y la API no usa.
-- 2) Separar las políticas de administrador (antes "for all") para que no se sumen a las de lectura.
-- 3) Cerrar public.rls_auto_enable() (función del ajuste "RLS automático") a la API; el disparador de eventos sigue funcionando.

revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on public.ato_indicadores from anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['anios_lectivos','niveles','docentes','secciones','matriculas'] loop
    execute format('drop policy if exists %I on public.%I',
      case t when 'anios_lectivos' then 'anios admin' when 'niveles' then 'niveles admin' when 'docentes' then 'docentes admin'
             when 'secciones' then 'secciones admin' else 'matriculas admin' end, t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.soy_admin_de(institucion_id)))', t||' admin crear', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)))', t||' admin editar', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select private.soy_admin_de(institucion_id)))', t||' admin borrar', t);
  end loop;
end $$;

drop policy if exists "docente_seccion admin" on public.docente_seccion;
create policy "docente_seccion admin crear" on public.docente_seccion for insert to authenticated
  with check (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)));
create policy "docente_seccion admin editar" on public.docente_seccion for update to authenticated
  using (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)))
  with check (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)));
create policy "docente_seccion admin borrar" on public.docente_seccion for delete to authenticated
  using (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)));
