-- Plantilla: permisos por rol con varias organizaciones en la misma base (Postgres / Supabase).
-- Cambiar «organizacion», «persona», «grupo» y «registro» por los nombres del proyecto.
-- Roles: miembro (ve sus grupos) y administrador (ve toda SU organización, nunca otra).

create schema if not exists private;                 -- no se expone por la API
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.organizaciones (id uuid primary key default gen_random_uuid(), nombre text not null);
create table public.personas (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones(id),
  usuario_id uuid unique references auth.users(id) on delete set null,
  nombre text not null, es_admin boolean not null default false, activa boolean not null default true);
create table public.grupos (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones(id), nombre text not null);
create table public.persona_grupo (
  persona_id uuid not null references public.personas(id) on delete cascade,
  grupo_id uuid not null references public.grupos(id) on delete cascade, primary key (persona_id, grupo_id));
create table public.registros (
  id uuid primary key default gen_random_uuid(),
  grupo_id uuid not null references public.grupos(id), texto text not null);
create index on public.personas (organizacion_id);
create index on public.grupos (organizacion_id);
create index on public.persona_grupo (grupo_id);
create index on public.registros (grupo_id);

-- Conjuntos: qué puede ver el usuario actual. Se calculan UNA vez por consulta.
create or replace function private.orgs_que_administro() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select p.organizacion_id from public.personas p
   where p.usuario_id = (select auth.uid()) and p.activa and p.es_admin
$$;
create or replace function private.mis_grupos() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select g.id from public.grupos g join public.personas p on p.organizacion_id = g.organizacion_id
   where p.usuario_id = (select auth.uid()) and p.activa
     and (p.es_admin or exists (select 1 from public.persona_grupo pg where pg.grupo_id = g.id and pg.persona_id = p.id))
$$;
create or replace function private.mi_organizacion() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.organizacion_id from public.personas p where p.usuario_id = (select auth.uid()) and p.activa
$$;
revoke all on function private.orgs_que_administro(), private.mis_grupos(), private.mi_organizacion() from public, anon;
grant execute on function private.orgs_que_administro(), private.mis_grupos(), private.mi_organizacion() to authenticated;

alter table public.organizaciones enable row level security;
alter table public.personas       enable row level security;
alter table public.grupos         enable row level security;
alter table public.persona_grupo  enable row level security;
alter table public.registros      enable row level security;

-- Lectura: una política por tabla, con «in (select conjunto)».
create policy "organizacion lectura" on public.organizaciones for select to authenticated
  using (id = (select private.mi_organizacion()));
create policy "personas lectura" on public.personas for select to authenticated
  using (usuario_id = (select auth.uid()) or organizacion_id in (select private.orgs_que_administro()));
create policy "grupos lectura" on public.grupos for select to authenticated
  using (id in (select private.mis_grupos()));
create policy "persona_grupo lectura" on public.persona_grupo for select to authenticated
  using (grupo_id in (select private.mis_grupos()));
create policy "registros lectura" on public.registros for select to authenticated
  using (grupo_id in (select private.mis_grupos()));

-- Escritura: una política por acción. «with check» impide mover la fila a donde no se tiene permiso.
create policy "registros crear" on public.registros for insert to authenticated
  with check (grupo_id in (select private.mis_grupos()));
create policy "registros editar" on public.registros for update to authenticated
  using (grupo_id in (select private.mis_grupos())) with check (grupo_id in (select private.mis_grupos()));
create policy "registros borrar admin" on public.registros for delete to authenticated
  using (grupo_id in (select g.id from public.grupos g where g.organizacion_id in (select private.orgs_que_administro())));
create policy "personas editar admin" on public.personas for update to authenticated
  using (organizacion_id in (select private.orgs_que_administro()))
  with check (organizacion_id in (select private.orgs_que_administro()));

-- Privilegios: se quita todo y se da solo lo que usa la app.
revoke all on public.organizaciones, public.personas, public.grupos, public.persona_grupo, public.registros from anon, authenticated;
grant select on public.organizaciones, public.personas, public.grupos, public.persona_grupo, public.registros to authenticated;
grant insert, update, delete on public.registros to authenticated;
grant update (nombre, es_admin, activa) on public.personas to authenticated;
