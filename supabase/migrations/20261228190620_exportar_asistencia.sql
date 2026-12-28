-- Descargar la asistencia de una sección para cargarla en el Registro Académico (archivo JSON, 2026-12-28).
--
-- Docente: solo sus materias. Con p_todas = true (administrador y auxiliares): todas las materias de la sección.
-- Solo lleva sesiones confirmadas. No guarda ni cambia nada: es una consulta.
-- Es una función y no una lectura directa porque el auxiliar no ve la tabla «estudiantes» y el archivo
-- necesita la cédula para reconocer a cada uno en la computadora del docente.
--
-- Cada grupo es una materia de un docente. Si el mismo docente da la materia y su apoyo (Matemática + FAE), van juntas.
-- Los estudiantes van una vez por grupo y las sesiones los nombran por su posición (0, 1, 2…):
--   marcas       [posición, lección, estado]  T, AI, J, E o PN. Lo que no aparece es presente.
--   fuera        posiciones que no estaban en la lista de esa sesión
--   justificadas posiciones que el docente justificó en su propio registro (la marca oficial sigue AI)
create or replace function private.exportar_asistencia(p_seccion uuid, p_todas boolean default false, p_periodo int default null,
                                                       p_desde date default null, p_hasta date default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_doc uuid; v_inst uuid; v_admin boolean; r jsonb;
begin
  select x.docente_id, x.institucion_id, x.es_admin into v_doc, v_inst, v_admin from private.docente_actual() x;
  if coalesce(p_todas, false) and not (v_admin or private.soy_auxiliar_de(v_inst)) then
    raise exception 'Solo el administrador y los auxiliares descargan la asistencia de todas las materias.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.secciones s where s.id = p_seccion and s.institucion_id = v_inst) then
    raise exception 'No encontré esa sección.' using errcode = 'P0002';
  end if;

  with asig as (
    select a.id, coalesce(private.asignacion_principal(a.id), a.id) as grupo
      from public.asignaciones a
     where a.seccion_id = p_seccion and (coalesce(p_todas, false) or a.docente_id = v_doc)),
  ses as (
    select s.id, g.grupo, s.fecha, s.periodo, s.bloque_inicio, s.cantidad_lecciones, s.estado, s.creado_en, a.docente_id
      from asig g
      join public.asignaciones a on a.id = g.id
      join public.asistencia_sesiones s on s.asignacion_id = g.id
     where s.eliminado_en is null
       and (p_periodo is null or s.periodo = p_periodo)
       and (p_desde is null or s.fecha >= p_desde) and (p_hasta is null or s.fecha <= p_hasta)),
  cer as (select * from ses where estado = 'cerrada'),
  lis as (select c.grupo, c.id as sesion_id, l.estudiante_id from cer c join public.asistencia_lista l on l.sesion_id = c.id),
  est as (
    select x.grupo, e.id, e.id_externo, e.cedula, e.nombre, e.apellido1, e.apellido2,
           (row_number() over (partition by x.grupo order by e.apellido1, e.apellido2, e.nombre, e.id) - 1)::int as n
      from (select distinct grupo, estudiante_id from lis) x join public.estudiantes e on e.id = x.estudiante_id),
  mar as (
    select x.sesion_id, jsonb_agg(jsonb_build_array(e.n, x.numero_leccion, x.estado) order by e.n, x.numero_leccion) as v
      from cer c join public.asistencia_excepciones x on x.sesion_id = c.id
      join lis l on l.sesion_id = x.sesion_id and l.estudiante_id = x.estudiante_id
      join est e on e.grupo = c.grupo and e.id = x.estudiante_id
     group by x.sesion_id),
  fue as (
    select c.id as sesion_id, jsonb_agg(e.n order by e.n) as v
      from cer c join est e on e.grupo = c.grupo
      left join lis l on l.sesion_id = c.id and l.estudiante_id = e.id
     where l.estudiante_id is null group by c.id),
  jus as (
    select c.id as sesion_id, jsonb_agg(e.n order by e.n) as v
      from cer c join public.asistencia_justif_docente j on j.sesion_id = c.id and j.docente_id = c.docente_id
      join est e on e.grupo = c.grupo and e.id = j.estudiante_id
     group by c.id)
  select jsonb_build_object(
    'colegio', (select jsonb_build_object('nombre', i.nombre, 'codigo', i.codigo_mep) from public.instituciones i where i.id = v_inst),
    'anio', al.anio,
    'sin_confirmar', (select count(*) from ses where estado <> 'cerrada'),
    'grupos', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', a.id,
          'seccion', sec.nombre, 'nivel', n.nivel,
          'materia', m.nombre, 'docente', coalesce(d.nombre_completo, ''),
          -- Lecciones de apoyo que da otro docente: la nota de la web las suma y este grupo no las lleva.
          'apoyo_aparte', exists (
            select 1 from public.asistencia_sesiones o join public.materias mo on mo.id = o.materia_id
             where o.seccion_id = sec.id and mo.materia_principal_id = a.materia_id and o.estado = 'cerrada' and o.eliminado_en is null
               and o.asignacion_id not in (select z.id from asig z where z.grupo = a.id)),
          'estudiantes', (select jsonb_agg(jsonb_build_object('id', e.id_externo, 'cedula', e.cedula, 'nombre', e.nombre,
                                 'apellido1', e.apellido1, 'apellido2', e.apellido2) order by e.n) from est e where e.grupo = a.id),
          'sesiones', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('fecha', c.fecha, 'periodo', c.periodo, 'lecciones', c.cantidad_lecciones,
                                 'marcas', mar.v, 'fuera', fue.v, 'justificadas', jus.v)) order by c.fecha, coalesce(c.bloque_inicio, 0), c.creado_en)
                         from cer c left join mar on mar.sesion_id = c.id left join fue on fue.sesion_id = c.id left join jus on jus.sesion_id = c.id
                        where c.grupo = a.id))
        order by m.nombre, d.nombre_completo, a.id)
      from public.asignaciones a
      join public.materias m on m.id = a.materia_id
      left join public.docentes d on d.id = a.docente_id
     where a.id in (select grupo from cer)), '[]'::jsonb))
    into r
    from public.secciones sec
    join public.anios_lectivos al on al.id = sec.anio_lectivo_id
    join public.niveles n on n.id = sec.nivel_id
   where sec.id = p_seccion;
  return r;
end $$;

create or replace function public.exportar_asistencia(p_seccion uuid, p_todas boolean default false, p_periodo int default null,
                                                      p_desde date default null, p_hasta date default null)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.exportar_asistencia(p_seccion, p_todas, p_periodo, p_desde, p_hasta) $$;

revoke all on function private.exportar_asistencia(uuid, boolean, int, date, date), public.exportar_asistencia(uuid, boolean, int, date, date) from public, anon;
grant execute on function private.exportar_asistencia(uuid, boolean, int, date, date), public.exportar_asistencia(uuid, boolean, int, date, date) to authenticated;
