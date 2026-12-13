-- Esquema inicial de Boletas ATO web.
-- Sigue la base escolar JSON 1.0.0 del Registro Académico MEP: cada tabla guarda el ID externo (COL-…, SEC-…, EST-…, ATO-…).
-- Seguridad: RLS en todas las tablas. El docente ve y escribe solo sus secciones; el administrador ve todo su colegio.
-- Grants explícitos a authenticated. A anon solo se le da lectura del catálogo de indicadores.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ============ Tablas ============

create table public.instituciones (
  id uuid primary key default gen_random_uuid(),
  id_externo text not null unique,               -- COL-…
  nombre text not null,
  tipo text not null default '',
  direccion_regional text not null default '',
  circuito text not null default '',
  provincia text not null default '',
  canton text not null default '',
  telefono text not null default '',
  correo text not null default '',
  estado text not null default 'active',
  creado_en timestamptz not null default now()
);

create table public.anios_lectivos (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text not null,                      -- AY-2026
  anio int not null,
  nombre text not null default '',
  fecha_inicio date,
  fecha_fin date,
  estado text not null default 'active',
  unique (institucion_id, id_externo)
);

create table public.niveles (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text not null,                      -- GRD-07
  nombre text not null,
  nivel int,
  orden int not null default 0,
  estado text not null default 'active',
  unique (institucion_id, id_externo)
);

create table public.docentes (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text not null,                      -- DOC-…
  auth_user_id uuid unique references auth.users(id) on delete set null,
  cedula text not null default '',
  nombre text not null default '',
  apellido1 text not null default '',
  apellido2 text not null default '',
  nombre_completo text not null default '',
  correo text not null,
  rol text not null default 'profesor_guia',     -- rol del Registro (profesor_guia, docente, orientacion…)
  es_admin boolean not null default false,       -- administrador del colegio en esta app
  estado text not null default 'active',
  unique (institucion_id, id_externo),
  unique (institucion_id, correo)
);

create table public.secciones (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  anio_lectivo_id uuid not null references public.anios_lectivos(id) on delete restrict,
  nivel_id uuid not null references public.niveles(id) on delete restrict,
  id_externo text not null,                      -- SEC-2026-07-1
  nombre text not null,
  docente_guia_id uuid references public.docentes(id) on delete set null,
  capacidad int,
  estado text not null default 'active',
  unique (institucion_id, id_externo)
);

create table public.docente_seccion (
  docente_id uuid not null references public.docentes(id) on delete cascade,
  seccion_id uuid not null references public.secciones(id) on delete cascade,
  rol text not null default 'guia',              -- guia | docente | orientacion
  primary key (docente_id, seccion_id)
);

create table public.estudiantes (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text not null,                      -- EST-…
  cedula text not null default '',
  nombre text not null,
  apellido1 text not null default '',
  apellido2 text not null default '',
  nombre_completo text not null default '',
  fecha_nacimiento date,
  genero text not null default '',
  telefono text not null default '',
  correo text not null default '',
  direccion text not null default '',
  encargado_nombre text not null default '',
  encargado_telefono text not null default '',
  encargado_correo text not null default '',
  estado text not null default 'active',
  unique (institucion_id, id_externo)
);

create table public.matriculas (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text not null,                      -- MAT-…
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  anio_lectivo_id uuid not null references public.anios_lectivos(id) on delete restrict,
  nivel_id uuid not null references public.niveles(id) on delete restrict,
  seccion_id uuid not null references public.secciones(id) on delete restrict,
  fecha_inicio date,
  fecha_fin date,
  vigente boolean not null default true,
  estado text not null default 'active',
  unique (institucion_id, id_externo)
);

create table public.ato_indicadores (
  codigo int primary key check (codigo between 1 and 74),
  dimension text not null,
  descripcion text not null
);

create table public.boletas (
  id uuid primary key default gen_random_uuid(),
  institucion_id uuid not null references public.instituciones(id) on delete restrict,
  id_externo text,                               -- ATO-2026-0001 (las nuevas pueden no tenerlo)
  estudiante_id uuid not null references public.estudiantes(id) on delete restrict,
  seccion_id uuid not null references public.secciones(id) on delete restrict,
  fecha_registro date not null default current_date,
  estado text not null default 'Activada'
    check (estado in ('Activada','En proceso','En espera','Cerrada','Eliminada')),
  observaciones text not null default '' check (char_length(observaciones) <= 3000),
  fecha_activacion date,
  fecha_cierre date,
  creado_por uuid references public.docentes(id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (institucion_id, id_externo)
);

create table public.boleta_alertas (
  boleta_id uuid not null references public.boletas(id) on delete cascade,
  codigo int not null references public.ato_indicadores(codigo),
  primary key (boleta_id, codigo)
);

create table public.plan_acciones (
  id uuid primary key default gen_random_uuid(),
  boleta_id uuid not null references public.boletas(id) on delete cascade,
  orden int not null default 0,
  accion text not null default '' check (char_length(accion) <= 500),
  fecha_inicio date,
  fecha_final date,
  responsable text not null default '',
  observaciones text not null default '',
  institucion_referida text not null default ''
);

create table public.contactos_familia (
  id uuid primary key default gen_random_uuid(),
  boleta_id uuid not null references public.boletas(id) on delete cascade,
  orden int not null default 0,
  fecha date,
  via_contacto text not null default '',
  persona_contactada text not null default '',
  comentarios text not null default ''
);

-- Índices para las políticas y las consultas habituales
create index on public.anios_lectivos (institucion_id);
create index on public.niveles (institucion_id);
create index on public.secciones (institucion_id);
create index on public.secciones (anio_lectivo_id);
create index on public.secciones (nivel_id);
create index on public.secciones (docente_guia_id);
create index on public.docente_seccion (seccion_id);
create index on public.estudiantes (institucion_id);
create index on public.matriculas (estudiante_id);
create index on public.matriculas (seccion_id);
create index on public.matriculas (anio_lectivo_id);
create index on public.matriculas (nivel_id);
create index on public.matriculas (institucion_id);
create index on public.boletas (seccion_id);
create index on public.boletas (estudiante_id);
create index on public.boletas (institucion_id);
create index on public.boletas (creado_por);
create index on public.boleta_alertas (codigo);
create index on public.plan_acciones (boleta_id);
create index on public.contactos_familia (boleta_id);

-- ============ Funciones auxiliares (esquema privado, no expuesto por la API) ============

create or replace function private.mi_docente_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select d.id from public.docentes d
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
  limit 1
$$;

create or replace function private.mi_institucion_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select d.institucion_id from public.docentes d
  where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
  limit 1
$$;

create or replace function private.soy_admin_de(p_institucion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.docentes d
    where d.auth_user_id = (select auth.uid()) and d.estado = 'active'
      and d.es_admin and d.institucion_id = p_institucion)
$$;

create or replace function private.puedo_ver_seccion(p_seccion uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.secciones s
    join public.docentes d on d.institucion_id = s.institucion_id
    where s.id = p_seccion and d.auth_user_id = (select auth.uid()) and d.estado = 'active'
      and (d.es_admin
           or s.docente_guia_id = d.id
           or exists (select 1 from public.docente_seccion ds where ds.seccion_id = s.id and ds.docente_id = d.id)))
$$;

create or replace function private.puedo_ver_estudiante(p_estudiante uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.estudiantes e
    where e.id = p_estudiante and private.soy_admin_de(e.institucion_id))
  or exists (
    select 1 from public.matriculas m
    where m.estudiante_id = p_estudiante and m.vigente and private.puedo_ver_seccion(m.seccion_id))
$$;

create or replace function private.puedo_ver_boleta(p_boleta uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.boletas b
    where b.id = p_boleta and private.puedo_ver_seccion(b.seccion_id))
$$;

revoke all on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Vincula al docente con su usuario de Auth cuando entra por primera vez con su correo
create or replace function private.vincular_docente()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.docentes
     set auth_user_id = new.id
   where auth_user_id is null and lower(correo) = lower(new.email);
  return new;
end $$;
revoke all on function private.vincular_docente() from public, anon, authenticated;

create trigger al_crear_usuario_vincular_docente
  after insert on auth.users
  for each row execute function private.vincular_docente();

-- actualizado_en automático
create or replace function private.tocar_actualizado_en()
returns trigger language plpgsql set search_path = '' as $$
begin new.actualizado_en := now(); return new; end $$;
create trigger boletas_actualizado_en before update on public.boletas
  for each row execute function private.tocar_actualizado_en();

-- ============ RLS ============

alter table public.instituciones     enable row level security;
alter table public.anios_lectivos    enable row level security;
alter table public.niveles           enable row level security;
alter table public.docentes          enable row level security;
alter table public.secciones         enable row level security;
alter table public.docente_seccion   enable row level security;
alter table public.estudiantes       enable row level security;
alter table public.matriculas        enable row level security;
alter table public.ato_indicadores   enable row level security;
alter table public.boletas           enable row level security;
alter table public.boleta_alertas    enable row level security;
alter table public.plan_acciones     enable row level security;
alter table public.contactos_familia enable row level security;

-- Catálogo: lectura para todos
create policy "catalogo lectura" on public.ato_indicadores for select to anon, authenticated using (true);

-- Datos del colegio: lectura para sus docentes, escritura solo administrador
create policy "institucion lectura" on public.instituciones for select to authenticated
  using (id = (select private.mi_institucion_id()));
create policy "institucion admin" on public.instituciones for update to authenticated
  using ((select private.soy_admin_de(id))) with check ((select private.soy_admin_de(id)));

create policy "anios lectura" on public.anios_lectivos for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "anios admin" on public.anios_lectivos for all to authenticated
  using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)));

create policy "niveles lectura" on public.niveles for select to authenticated
  using (institucion_id = (select private.mi_institucion_id()));
create policy "niveles admin" on public.niveles for all to authenticated
  using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)));

create policy "docentes lectura" on public.docentes for select to authenticated
  using (auth_user_id = (select auth.uid()) or (select private.soy_admin_de(institucion_id)));
create policy "docentes admin" on public.docentes for all to authenticated
  using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)));

create policy "secciones lectura" on public.secciones for select to authenticated
  using ((select private.puedo_ver_seccion(id)));
create policy "secciones admin" on public.secciones for all to authenticated
  using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)));

create policy "docente_seccion lectura" on public.docente_seccion for select to authenticated
  using (docente_id = (select private.mi_docente_id()) or (select private.puedo_ver_seccion(seccion_id)));
create policy "docente_seccion admin" on public.docente_seccion for all to authenticated
  using (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)))
  with check (exists (select 1 from public.secciones s where s.id = seccion_id and private.soy_admin_de(s.institucion_id)));

-- Estudiantes: el docente ve y corrige datos de contacto de los de sus secciones; crear y borrar, solo administrador
create policy "estudiantes lectura" on public.estudiantes for select to authenticated
  using ((select private.puedo_ver_estudiante(id)));
create policy "estudiantes actualizar" on public.estudiantes for update to authenticated
  using ((select private.puedo_ver_estudiante(id)))
  with check (institucion_id = (select private.mi_institucion_id()));
create policy "estudiantes crear admin" on public.estudiantes for insert to authenticated
  with check ((select private.soy_admin_de(institucion_id)));
create policy "estudiantes borrar admin" on public.estudiantes for delete to authenticated
  using ((select private.soy_admin_de(institucion_id)));

create policy "matriculas lectura" on public.matriculas for select to authenticated
  using ((select private.puedo_ver_seccion(seccion_id)));
create policy "matriculas admin" on public.matriculas for all to authenticated
  using ((select private.soy_admin_de(institucion_id))) with check ((select private.soy_admin_de(institucion_id)));

-- Boletas: el docente las maneja en sus secciones; borrar de verdad, solo administrador (lo normal es estado 'Eliminada')
create policy "boletas lectura" on public.boletas for select to authenticated
  using ((select private.puedo_ver_seccion(seccion_id)));
create policy "boletas crear" on public.boletas for insert to authenticated
  with check (
    (select private.puedo_ver_seccion(seccion_id))
    and institucion_id = (select private.mi_institucion_id())
    and exists (select 1 from public.matriculas m
                where m.estudiante_id = boletas.estudiante_id and m.seccion_id = boletas.seccion_id));
create policy "boletas actualizar" on public.boletas for update to authenticated
  using ((select private.puedo_ver_seccion(seccion_id)))
  with check ((select private.puedo_ver_seccion(seccion_id)) and institucion_id = (select private.mi_institucion_id()));
create policy "boletas borrar admin" on public.boletas for delete to authenticated
  using ((select private.soy_admin_de(institucion_id)));

create policy "alertas por boleta" on public.boleta_alertas for all to authenticated
  using ((select private.puedo_ver_boleta(boleta_id))) with check ((select private.puedo_ver_boleta(boleta_id)));
create policy "acciones por boleta" on public.plan_acciones for all to authenticated
  using ((select private.puedo_ver_boleta(boleta_id))) with check ((select private.puedo_ver_boleta(boleta_id)));
create policy "contactos por boleta" on public.contactos_familia for all to authenticated
  using ((select private.puedo_ver_boleta(boleta_id))) with check ((select private.puedo_ver_boleta(boleta_id)));

-- ============ Grants (el proyecto no da acceso automático a tablas nuevas) ============

grant usage on schema public to anon, authenticated;
grant select on public.ato_indicadores to anon, authenticated;
grant select, update on public.instituciones to authenticated;
grant select, insert, update, delete on
  public.anios_lectivos, public.niveles, public.docentes, public.secciones, public.docente_seccion,
  public.estudiantes, public.matriculas, public.boletas, public.boleta_alertas,
  public.plan_acciones, public.contactos_familia
  to authenticated;

-- ============ Catálogo de los 74 indicadores (de lib/ato-alertas.ts, idéntico al del Registro) ============
insert into public.ato_indicadores (codigo, dimension, descripcion) values
  (1, 'Desempeño Educativo', 'Reincorporación de matrícula'),
  (2, 'Desempeño Educativo', 'Repitencia (ha repetido una o más veces)'),
  (3, 'Desempeño Educativo', 'Sobreedad (dos o más años de sobreedad)'),
  (4, 'Desempeño Educativo', 'Traslados frecuentes de institución educativa'),
  (5, 'Desempeño Educativo', 'Bajo rendimiento académico (nota inferior a 65)'),
  (6, 'Desempeño Educativo', 'Expulsión o exclusión temporal'),
  (7, 'Desempeño Educativo', 'Ausentismo recurrente'),
  (8, 'Desempeño Educativo', 'Dificultades en lectoescritura'),
  (9, 'Desempeño Educativo', 'Dificultades de aprendizaje'),
  (10, 'Convivencia Educativa', 'Desmotivación o desinterés hacia el estudio'),
  (11, 'Convivencia Educativa', 'Cambios bruscos de estado de ánimo'),
  (12, 'Convivencia Educativa', 'Aislamiento o retraimiento social'),
  (13, 'Convivencia Educativa', 'Conductas agresivas o disruptivas'),
  (14, 'Convivencia Educativa', 'Acoso escolar — víctima (bullying)'),
  (15, 'Convivencia Educativa', 'Acoso escolar — agresor (bullying)'),
  (16, 'Convivencia Educativa', 'Ciberbullying'),
  (17, 'Convivencia Educativa', 'Violencia física entre pares'),
  (18, 'Convivencia Educativa', 'Violencia verbal o emocional'),
  (19, 'Convivencia Educativa', 'Consumo de sustancias (tabaco, alcohol, drogas)'),
  (20, 'Convivencia Educativa', 'Porte de armas u objetos peligrosos'),
  (21, 'Convivencia Educativa', 'Pertenencia a grupos de riesgo o pandillas'),
  (22, 'Convivencia Educativa', 'Actitudes xenofóbicas o discriminatorias'),
  (23, 'Convivencia Educativa', 'Conflictos reiterados con docentes o autoridades'),
  (24, 'Convivencia Educativa', 'Crisis de identidad'),
  (25, 'Convivencia Educativa', 'Conductas sexuales inapropiadas en el centro'),
  (26, 'Convivencia Educativa', 'Exposición o distribución de pornografía / sexting'),
  (27, 'Socioeconómica', 'Desempleo o trabajo informal del grupo familiar'),
  (28, 'Socioeconómica', 'Trabajo informal del estudiante'),
  (29, 'Socioeconómica', 'Estudiante jefe o jefa de hogar'),
  (30, 'Socioeconómica', 'Situación de pobreza o pobreza extrema'),
  (31, 'Familia y Hogares', 'Consumo de sustancias por parte del encargado(a)'),
  (32, 'Familia y Hogares', 'Bajo nivel educativo del encargado(a)'),
  (33, 'Familia y Hogares', 'Muerte reciente de familiar cercano'),
  (34, 'Familia y Hogares', 'Negligencia o abandono por parte del grupo familiar'),
  (35, 'Familia y Hogares', 'Cuido inadecuado de menores en el hogar'),
  (36, 'Salud y Sexualidad', 'Embarazo adolescente'),
  (37, 'Salud y Sexualidad', 'Relaciones sentimentales inapropiadas o de riesgo'),
  (38, 'Salud y Sexualidad', 'Estudiante madre o padre adolescente'),
  (39, 'Salud y Sexualidad', 'Enfermedades crónicas sin atención'),
  (40, 'Salud y Sexualidad', 'Adicciones a sustancias'),
  (41, 'Salud y Sexualidad', 'Discapacidad sin apoyo institucional'),
  (42, 'Salud y Sexualidad', 'Problemas de salud mental no atendidos'),
  (43, 'Diversidad e Inclusión', 'Pertenencia a comunidad indígena'),
  (44, 'Diversidad e Inclusión', 'Barrera idiomática'),
  (45, 'Diversidad e Inclusión', 'Condición migrante'),
  (46, 'Diversidad e Inclusión', 'Riesgo de deportación'),
  (47, 'Diversidad e Inclusión', 'Incompatibilidad cultural con el sistema educativo'),
  (48, 'Diversidad e Inclusión', 'Discriminación por orientación sexual'),
  (49, 'Diversidad e Inclusión', 'Discriminación por identidad de género'),
  (50, 'Diversidad e Inclusión', 'Discriminación por etnia o raza'),
  (51, 'Diversidad e Inclusión', 'Necesidades educativas especiales sin atender'),
  (52, 'Diversidad e Inclusión', 'Altas capacidades sin atender'),
  (53, 'Diversidad e Inclusión', 'Problemas de accesibilidad física'),
  (54, 'Diversidad e Inclusión', 'Sin acceso a tecnología o conectividad'),
  (55, 'Apoyos', 'Sin apoyo curricular adecuado'),
  (56, 'Apoyos', 'Sin apoyos específicos para discapacidad'),
  (57, 'Apoyos', 'Sin servicios para altas capacidades'),
  (58, 'Apoyos', 'Sin acceso a becas o beneficios disponibles'),
  (59, 'Apoyos', 'Sin transporte adecuado para llegar al centro'),
  (60, 'Apoyos', 'Falta de materiales o útiles educativos'),
  (61, 'Apoyos', 'Sin acceso al comedor escolar'),
  (62, 'Apoyos', 'Sin apoyo psicológico o de orientación'),
  (63, 'Apoyos', 'Sin apoyo de trabajo social'),
  (64, 'Salud Integral', 'Ideación suicida'),
  (65, 'Salud Integral', 'Autolesiones'),
  (66, 'Salud Integral', 'Trastornos alimentarios'),
  (67, 'Salud Integral', 'Alergias o condiciones médicas graves'),
  (68, 'Salud Integral', 'Hospitalización reciente'),
  (69, 'Salud Integral', 'Diagnóstico de enfermedad grave o crónica'),
  (70, 'Violencias y Abuso', 'Acoso sexual en el entorno educativo'),
  (71, 'Violencias y Abuso', 'Abuso sexual'),
  (72, 'Violencias y Abuso', 'Violencia intrafamiliar'),
  (73, 'Violencias y Abuso', 'Vinculación con organizaciones criminales'),
  (74, 'Violencias y Abuso', 'Refugiado(a) o en proceso de asilo');
