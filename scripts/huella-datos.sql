-- @skill: supabase-migracion-probada
-- Huella (md5 por tabla) de los datos cargados, calculada sobre el contenido y los id_externo, no sobre los uuid.
-- Sirve para comprobar que Supabase tiene exactamente lo mismo que supabase/seed.sql:
-- correr esta consulta en Supabase y en una base local cargada con el seed, y comparar.
-- Huella del seed de COL-PRUEBA-001 (2026-12-13): estudiantes 1090837e47c3fea1bb4d0ec084d34961, boletas d29315d6b02f2b33470e21cd16db9f5f.
select json_build_object(
 'inst', (select md5(string_agg(concat_ws('|',id_externo,nombre,tipo,direccion_regional,circuito,provincia,canton,telefono,correo,estado),'#' order by id_externo)) from public.instituciones),
 'anios', (select md5(string_agg(concat_ws('|',id_externo,anio,nombre,fecha_inicio,fecha_fin,estado),'#' order by id_externo)) from public.anios_lectivos),
 'niveles', (select md5(string_agg(concat_ws('|',id_externo,nombre,nivel,orden,estado),'#' order by id_externo)) from public.niveles),
 'docentes', (select md5(string_agg(concat_ws('|',id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,correo,rol,es_admin,estado),'#' order by id_externo)) from public.docentes),
 'secciones', (select md5(string_agg(concat_ws('|',s.id_externo,a.id_externo,g.id_externo,s.nombre,d.id_externo,s.capacidad,s.estado),'#' order by s.id_externo)) from public.secciones s join public.anios_lectivos a on a.id=s.anio_lectivo_id join public.niveles g on g.id=s.nivel_id left join public.docentes d on d.id=s.docente_guia_id),
 'doc_sec', (select md5(string_agg(concat_ws('|',d.id_externo,s.id_externo,x.rol),'#' order by d.id_externo,s.id_externo)) from public.docente_seccion x join public.docentes d on d.id=x.docente_id join public.secciones s on s.id=x.seccion_id),
 'estudiantes', (select md5(string_agg(concat_ws('|',id_externo,cedula,nombre,apellido1,apellido2,nombre_completo,fecha_nacimiento,genero,estado),'#' order by id_externo)) from public.estudiantes),
 'matriculas', (select md5(string_agg(concat_ws('|',m.id_externo,e.id_externo,a.id_externo,g.id_externo,s.id_externo,m.fecha_inicio,coalesce(m.fecha_fin::text,'-'),m.vigente,m.estado),'#' order by m.id_externo)) from public.matriculas m join public.estudiantes e on e.id=m.estudiante_id join public.anios_lectivos a on a.id=m.anio_lectivo_id join public.niveles g on g.id=m.nivel_id join public.secciones s on s.id=m.seccion_id),
 'boletas', (select md5(string_agg(concat_ws('|',b.id_externo,e.id_externo,s.id_externo,b.fecha_registro,b.estado,b.observaciones,b.fecha_activacion,coalesce(b.fecha_cierre::text,'-')),'#' order by b.id_externo)) from public.boletas b join public.estudiantes e on e.id=b.estudiante_id join public.secciones s on s.id=b.seccion_id),
 'alertas', (select md5(string_agg(concat_ws('|',b.id_externo,x.codigo),'#' order by b.id_externo,x.codigo)) from public.boleta_alertas x join public.boletas b on b.id=x.boleta_id),
 'acciones', (select md5(string_agg(concat_ws('|',b.id_externo,x.orden,x.accion,x.fecha_inicio,coalesce(x.fecha_final::text,'-'),x.responsable,x.observaciones,x.institucion_referida),'#' order by b.id_externo,x.orden)) from public.plan_acciones x join public.boletas b on b.id=x.boleta_id),
 'contactos', (select md5(string_agg(concat_ws('|',b.id_externo,x.orden,x.fecha,x.via_contacto,x.persona_contactada,x.comentarios),'#' order by b.id_externo,x.orden)) from public.contactos_familia x join public.boletas b on b.id=x.boleta_id)
) huella;
