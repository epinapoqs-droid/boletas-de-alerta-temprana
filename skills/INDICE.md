# Índice de skills de SAAT

> Lo genera `npm run skills` a partir de las etiquetas `@skill` del código y de `skills/indice.json`. No editarlo a mano.

5 listas y 15 en borrador. Para terminar un borrador, escribir `skills/guias/<nombre>/GUIA.md`.

## Base de datos y seguridad

| Skill | Estado | Qué enseña | Sirve para |
| --- | --- | --- | --- |
| [`supabase-permisos-por-rol`](#supabase-permisos-por-rol) | lista | Que cada persona vea solo lo suyo, con varias organizaciones en la misma base y sin volver lentas las consultas. | Cualquier app con cuentas |
| [`supabase-migracion-probada`](#supabase-migracion-probada) | lista | Escribir un cambio de base, probarlo con datos ficticios, aplicarlo y comprobar con huellas que quedó igual. | Cualquier proyecto con Supabase |
| [`supabase-funciones-seguras`](#supabase-funciones-seguras) | borrador | Poner las reglas en la base, todo en una transacción y con mensajes de error en español. | Cualquier proyecto con Supabase |
| [`supabase-respaldo-y-restauracion`](#supabase-respaldo-y-restauracion) | lista | Respaldo completo en JSON, copia semanal cifrada y prueba de que se puede restaurar. | Cualquier proyecto con Supabase |
| [`importar-con-simulacro`](#importar-con-simulacro) | lista | Cargar un archivo mostrando antes qué cambiaría, sin duplicar si se repite. | Registro, Asistencia, inventarios |
| [`historial-que-no-se-pisa`](#historial-que-no-se-pisa) | borrador | Guardar quién cambió qué, anular con motivo en vez de borrar y hacer cierres mensuales con huella. | Notas, expedientes, trámites |

## Construcción de la app

| Skill | Estado | Qué enseña | Sirve para |
| --- | --- | --- | --- |
| [`nextjs-supabase-arranque`](#nextjs-supabase-arranque) | borrador | Dejar lista una app con inicio de sesión, rutas protegidas y una sola llamada por pantalla. | Asistencia, Registro web |
| [`administrar-cuentas`](#administrar-cuentas) | borrador | Crear, restablecer y bloquear cuentas en lote, y dejar entrar a familias con la cédula. | Cualquier institución |
| [`panel-de-soporte`](#panel-de-soporte) | borrador | Un panel para que otra persona asigne grupos, materias y permisos sin ser administradora. | Apps con varios roles |
| [`excel-oficial-y-reportes`](#excel-oficial-y-reportes) | borrador | Llenar una plantilla oficial de Excel y crear reportes por fechas. | Boletas, actas, informes |
| [`buzon-y-mensajes-con-plantilla`](#buzon-y-mensajes-con-plantilla) | borrador | Mensajes internos, plantillas con versiones y envío a grupos completos. | Colegios, clínicas, asociaciones |
| [`tutorial-que-sabe-que-falta`](#tutorial-que-sabe-que-falta) | borrador | Un tutorial en pasos que revisa los datos reales y dice qué sigue. | Cualquier app con usuarios nuevos |

## Lógica escolar

| Skill | Estado | Qué enseña | Sirve para |
| --- | --- | --- | --- |
| [`asistencia-por-excepciones`](#asistencia-por-excepciones) | borrador | Todos empiezan presentes y solo se marcan tardías, ausencias y escapadas, con cierre, justificación y ausentismo. | Sistema de asistencia |
| [`horario-por-lecciones`](#horario-por-lecciones) | borrador | Con el número de lección y la cantidad, calcular la hora final contando recesos y almuerzo. | Asistencia, Horarios académicos |
| [`alerta-temprana-automatica`](#alerta-temprana-automatica) | borrador | Detectar una racha, abrir el caso solo, avisar y no repetir el aviso. | Estudiantes, pacientes, inventario |
| [`incidencias-con-reglamento`](#incidencias-con-reglamento) | borrador | Registrar faltas a partir de un reglamento oficial guardado como catálogo. | Registro, otros reglamentos |
| [`traslados-con-historial`](#traslados-con-historial) | borrador | Mover a un estudiante de sección sin perder su historia ni sus boletas. | Registro, Asistencia |
| [`materias-unidas-o-divididas`](#materias-unidas-o-divididas) | borrador | Tratar una materia y su fortalecimiento como una sola o como dos, según quién las da. | Registro, Horarios académicos |

## Forma de trabajar

| Skill | Estado | Qué enseña | Sirve para |
| --- | --- | --- | --- |
| [`bitacora-con-mapa`](#bitacora-con-mapa) | lista | Llevar bitácora, pendientes y traspasos, con un mapa que se genera solo. | Todos los proyectos |
| [`publicar-sin-filtrar-datos`](#publicar-sin-filtrar-datos) | borrador | Revisar claves y datos personales antes de enviar, y comprobar que quedó publicado. | Todo proyecto con GitHub |

## De dónde sale cada una

### supabase-permisos-por-rol

- [`supabase/migrations/20261217165036_rls_por_conjunto.sql`](../supabase/migrations/20261217165036_rls_por_conjunto.sql)
- [`supabase/migrations/20261213170616_ajustes_permisos_y_politicas.sql`](../supabase/migrations/20261213170616_ajustes_permisos_y_politicas.sql)

### supabase-migracion-probada

- [`scripts/huella-datos.sql`](../scripts/huella-datos.sql)
- [`scripts/probar-soporte.mjs`](../scripts/probar-soporte.mjs)

### supabase-funciones-seguras

- [`lib/session.ts`](../lib/session.ts)
- [`supabase/migrations/20261213175009_guardar_boleta.sql`](../supabase/migrations/20261213175009_guardar_boleta.sql)
- [`supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql`](../supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql) · `docente_actual`
- [`supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql`](../supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql) · `crear_estudiante`

### supabase-respaldo-y-restauracion

- [`scripts/probar-restauracion.mjs`](../scripts/probar-restauracion.mjs)
- [`scripts/restaurar-respaldo.mjs`](../scripts/restaurar-respaldo.mjs)
- [`supabase/migrations/20261219225448_soporte_cierra_autoasignacion.sql`](../supabase/migrations/20261219225448_soporte_cierra_autoasignacion.sql) · `respaldo_completo`
- `../respaldo-github/respaldo.yml`
- `../respaldo-github/probar-restauracion.yml`

### importar-con-simulacro

- [`app/admin/base/page.tsx`](../app/admin/base/page.tsx)
- [`app/admin/catalogo/page.tsx`](../app/admin/catalogo/page.tsx)
- [`lib/base-escolar.ts`](../lib/base-escolar.ts)
- [`supabase/migrations/20261213211357_importar_base_escolar.sql`](../supabase/migrations/20261213211357_importar_base_escolar.sql)

### historial-que-no-se-pisa

- [`app/api/respaldo/bitacoras/route.ts`](../app/api/respaldo/bitacoras/route.ts)
- [`supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql`](../supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql) · `armar_bitacora_ato`
- [`supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql`](../supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql) · `guardar_bitacora_ato`
- [`supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql`](../supabase/migrations/20261214152905_bitacora_respaldo_e_historial_ato.sql) · `generar_bitacoras_automaticas`
- [`supabase/migrations/20261216173040_incidencias_reac.sql`](../supabase/migrations/20261216173040_incidencias_reac.sql) · `anular_incidencia`

### nextjs-supabase-arranque

- [`app/api/inicio/route.ts`](../app/api/inicio/route.ts)
- [`lib/datos-docente.ts`](../lib/datos-docente.ts)
- [`lib/session.ts`](../lib/session.ts)
- [`lib/supabase/proxy.ts`](../lib/supabase/proxy.ts)
- [`lib/supabase/server.ts`](../lib/supabase/server.ts)
- [`proxy.ts`](../proxy.ts)

### administrar-cuentas

- [`app/api/admin/bloqueo/route.ts`](../app/api/admin/bloqueo/route.ts)
- [`app/api/admin/credenciales/route.ts`](../app/api/admin/credenciales/route.ts)
- [`app/api/admin/cuentas/route.ts`](../app/api/admin/cuentas/route.ts)
- [`app/api/admin/encargados/cuentas/route.ts`](../app/api/admin/encargados/cuentas/route.ts)
- [`lib/admin.ts`](../lib/admin.ts)

### panel-de-soporte

- [`app/soporte/page.tsx`](../app/soporte/page.tsx)
- [`supabase/migrations/20261219223755_panel_soporte.sql`](../supabase/migrations/20261219223755_panel_soporte.sql) · `soporte_actual`
- [`supabase/migrations/20261219223755_panel_soporte.sql`](../supabase/migrations/20261219223755_panel_soporte.sql) · `soporte_asignar_seccion`
- [`supabase/migrations/20261219223755_panel_soporte.sql`](../supabase/migrations/20261219223755_panel_soporte.sql) · `soporte_asignar_materia`

### excel-oficial-y-reportes

- [`app/api/asistencia/excel/route.ts`](../app/api/asistencia/excel/route.ts)
- [`app/api/boletas/[id]/excel/route.ts`](../app/api/boletas/%5Bid%5D/excel/route.ts)
- [`lib/excel-asistencia.ts`](../lib/excel-asistencia.ts)

### buzon-y-mensajes-con-plantilla

- [`app/buzon/page.tsx`](../app/buzon/page.tsx)
- [`app/familia/page.tsx`](../app/familia/page.tsx)
- [`supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql`](../supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql) · `buzon_render`
- [`supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql`](../supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql) · `buzon_plantilla_vigente`
- [`supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql`](../supabase/migrations/20261217203508_mensajes_predeterminados_y_difusion.sql) · `buzon_difundir`

### tutorial-que-sabe-que-falta

- [`app/tutorial/para-empezar.tsx`](../app/tutorial/para-empezar.tsx)
- [`app/tutorial/pasos.ts`](../app/tutorial/pasos.ts)

### asistencia-por-excepciones

- [`app/asistencia/page.tsx`](../app/asistencia/page.tsx)
- [`lib/asistencia.ts`](../lib/asistencia.ts)
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `guardar_asistencia`
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `cerrar_sesion`
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `reabrir_sesion`
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `resumen_asistencia`

### horario-por-lecciones

- [`lib/asistencia.ts`](../lib/asistencia.ts) (un tramo)

### alerta-temprana-automatica

- [`lib/ato-alertas.ts`](../lib/ato-alertas.ts)
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `ausente_en`
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `racha_ausente`
- [`supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql`](../supabase/migrations/20261215153723_asistencia_y_ato_automatico.sql) · `revisar_ato_sesion`

### incidencias-con-reglamento

- [`app/incidencias/page.tsx`](../app/incidencias/page.tsx)
- [`lib/faltas-reac.ts`](../lib/faltas-reac.ts)
- [`supabase/migrations/20261216173040_incidencias_reac.sql`](../supabase/migrations/20261216173040_incidencias_reac.sql) · `registrar_incidencia`
- [`supabase/migrations/20261216173040_incidencias_reac.sql`](../supabase/migrations/20261216173040_incidencias_reac.sql) · `anular_incidencia`

### traslados-con-historial

- [`app/api/students/trasladar/route.ts`](../app/api/students/trasladar/route.ts)
- [`supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql`](../supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql) · `buscar_estudiantes`
- [`supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql`](../supabase/migrations/20261213205301_traslados_y_nuevos_estudiantes.sql) · `trasladar_estudiante`

### materias-unidas-o-divididas

- [`scripts/probar-matematica-fae.mjs`](../scripts/probar-matematica-fae.mjs)
- [`supabase/migrations/20261226221717_matematica_fae_un_docente.sql`](../supabase/migrations/20261226221717_matematica_fae_un_docente.sql) · `asignacion_principal`
- [`supabase/migrations/20261226221717_matematica_fae_un_docente.sql`](../supabase/migrations/20261226221717_matematica_fae_un_docente.sql) · `asignaciones_unidas`

### bitacora-con-mapa

- Solo su guía y sus archivos en `skills/guias`.

### publicar-sin-filtrar-datos

- [`.gitignore`](../.gitignore)
