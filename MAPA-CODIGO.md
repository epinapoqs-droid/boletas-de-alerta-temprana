# Mapa del código de SAAT

> Lo escribe `npm run mapa`. **No editarlo a mano:** se pierde en la siguiente ejecución. `npm run mapa:revisar` avisa si quedó viejo.

## Cómo encontrar una falla

1. **Si sale un mensaje:** buscarlo en la [sección 6](#6-mensajes-de-error). Dice el archivo y la línea donde nace. «…» es un dato que cambia.
2. **Si falla una pantalla sin mensaje:** buscarla en la [sección 1](#1-pantallas), abrir su API o función de la base y seguir hasta las tablas.
3. **Dentro de un archivo grande:** buscar `MARK: <título>`. En VS Code las etiquetas salen en el minimapa.
4. **Si sale «Ocurrió un error con la base de datos.»:** el detalle queda en los registros de Vercel con `[supabase]`.

Las migraciones están en `supabase/migrations/`. De cada función se muestra la última versión; revisar en la base si alguna se cambió a mano.

15 pantallas · 28 rutas · 74 funciones públicas · 41 tablas y vistas · 250 mensajes

## 1. Pantallas

Cuenta también lo que usan sus componentes. El marco común (`app-shell.tsx`) no se repite.

| Pantalla | Archivo | Rutas que llama | Funciones de la base | Tablas directas |
|---|---|---|---|---|
| `/admin/base` | `app/admin/base/page.tsx` | — | `importar_base` | — |
| `/admin/catalogo` | `app/admin/catalogo/page.tsx` | — | `importar_catalogo` | — |
| **Encargados** `/admin/encargados` | `app/admin/encargados/page.tsx` | `/api/admin/credenciales`, `/api/admin/encargados/cuentas`, `/api/me` | `cambiar_ajustes_buzon`, `encargados_del_colegio`, `estado_encargado`, `guardar_encargado`, `quitar_encargado` | `buzon_ajustes` |
| **Administración** `/admin` | `app/admin/page.tsx` | `/api/admin/bloqueo`, `/api/admin/credenciales`, `/api/admin/cuentas`, `/api/admin/docentes`, `/api/admin/estado-supabase`, `/api/admin/permisos`, `/api/me` | — | — |
| **Apoyo** `/apoyo` | `app/apoyo/page.tsx` | `/api/apoyo/excel`, `/api/boletas/[id]/excel` | `apoyo_boletas`, `apoyo_estudiantes`, `apoyo_secciones`, `buscar_estudiantes`, `exportar_asistencia` | `boletas` |
| **Asistencia** `/asistencia` | `app/asistencia/page.tsx` | `/api/me` | `abrir_sesion`, `agregar_a_sesion`, `cambiar_periodo`, `cerrar_sesion`, `definir_grupo`, `detalle_sesion`, `eliminar_sesion`, `guardar_asistencia`, `justificar_ausencia`, `justificar_en_mi_registro`, `marcar_avisos_leidos`, `mis_asignaciones`, `mis_avisos`, `reabrir_sesion`, `resumen_asistencia`, `sesiones_de` | `asignacion_estudiantes`, `bloques_horario`, `matriculas` |
| **Buzón** `/buzon` | `app/buzon/page.tsx` | `/api/students` | `buzon_escribir`, `buzon_hilo`, `buzon_mis_hilos`, `encargado_de` | — |
| **Mi cuenta** `/cuenta` | `app/cuenta/page.tsx` | `/api/cuenta/clave`, `/auth/signout` | — | — |
| `/familia` | `app/familia/page.tsx` | `/auth/signout` | `buzon_hilo`, `buzon_mis_hilos`, `buzon_responder`, `familia_asistencia`, `familia_ausencias`, `familia_incidencias`, `familia_yo` | — |
| **Incidencias** `/incidencias` | `app/incidencias/page.tsx` | `/api/students` | `anular_incidencia`, `registrar_incidencia` | `docentes`, `faltas_reac`, `incidencias` |
| `/login` | `app/login/page.tsx` | `/auth/confirm` | — | — |
| `/` | `app/page.tsx` | `/api/asistencia/excel`, `/api/boletas`, `/api/boletas/[id]`, `/api/boletas/[id]/excel`, `/api/inicio`, `/api/students`, `/api/students/[id]`, `/api/students/[id]/historial-ato`, `/api/students/buscar`, `/api/students/trasladar`, `/auth/signout` | `buzon_mis_hilos`, `exportar_asistencia`, `familia_yo`, `mis_asignaciones`, `secciones_para_elegir`, `soporte_docentes`, `soporte_materias`, `soporte_secciones` | `encargado_estudiante` |
| **Respaldo** `/respaldo` | `app/respaldo/page.tsx` | `/api/respaldo`, `/api/respaldo/bitacoras`, `/api/respaldo/bitacoras/[id]`, `/api/respaldo/completo` | — | — |
| **Soporte** `/soporte` | `app/soporte/page.tsx` | — | `buscar_estudiantes`, `detalle_sesion`, `exportar_asistencia`, `justificar_ausencia`, `resumen_asistencia`, `sesiones_de`, `soporte_asignaciones_docente`, `soporte_asignar_materia`, `soporte_asignar_seccion`, `soporte_asistencia_seccion`, `soporte_crear_materia`, `soporte_docentes`, `soporte_editar_materia`, `soporte_fijar_materias`, `soporte_materias`, `soporte_materias_docentes`, `soporte_secciones`, `soporte_secciones_elegir`, `trasladar_estudiante` | `plan_estudios` |
| **Tutorial** `/tutorial` | `app/tutorial/page.tsx` | `/api/me` | `buzon_mis_hilos`, `mis_asignaciones`, `secciones_para_elegir`, `soporte_docentes`, `soporte_materias`, `soporte_secciones` | `encargado_estudiante` |

## 2. Rutas del servidor

| Ruta | Métodos | Para qué | Funciones de la base | Tablas directas | Lógica |
|---|---|---|---|---|---|
| `/api/admin/bloqueo` | POST | — | — | `docentes` | `lib/admin.ts`, `lib/session.ts` |
| `/api/admin/credenciales` | POST | — | — | `docentes` | `lib/admin.ts` |
| `/api/admin/cuentas` | POST | — | — | `docentes` | `lib/admin.ts`, `lib/clave-inicial.ts`, `lib/session.ts` |
| `/api/admin/docentes` | GET POST | Lista de docentes del colegio con el estado de su cuenta. | — | `docentes`, `secciones` | `lib/admin.ts`, `lib/clave-inicial.ts`, `lib/session.ts` |
| `/api/admin/encargados/cuentas` | POST | — | — | `docentes`, `encargados` | `lib/admin.ts`, `lib/clave-inicial.ts`, `lib/session.ts` |
| `/api/admin/estado-supabase` | GET | ESTADO DE SUPABASE: comprueba la conexión con consultas de SOLO LECTURA (SELECT). | — | `ato_indicadores`, `docentes`, `instituciones`, `secciones` | `lib/session.ts` |
| `/api/admin/permisos` | POST | — | — | `docentes` | `lib/admin.ts`, `lib/session.ts` |
| `/api/apoyo/excel` | GET | — | `exportar_asistencia` | `docentes` | `lib/asistencia-json.ts`, `lib/excel-asistencia.ts`, `lib/session.ts` |
| `/api/asistencia/excel` | GET | — | `detalle_sesion`, `mis_asignaciones`, `resumen_asistencia`, `sesiones_de` | `asistencia_excepciones`, `asistencia_justif_docente`, `asistencia_lista`, `docentes` | `lib/asistencia.ts`, `lib/excel-asistencia.ts`, `lib/session.ts` |
| `/api/boletas/[id]/excel` | GET | — | `apoyo_boletas` | `boletas`, `docentes` | `lib/boleta-detalle.ts`, `lib/session.ts` |
| `/api/boletas/[id]` | GET PUT DELETE | — | `apoyo_boletas`, `guardar_boleta` | `boletas`, `docentes` | `lib/boleta-detalle.ts`, `lib/boleta-schema.ts`, `lib/session.ts` |
| `/api/boletas` | GET POST | Boletas de las secciones del docente (RLS), sin las marcadas como Eliminada. | `buzon_no_leidos`, `guardar_boleta`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/boleta-schema.ts`, `lib/datos-docente.ts`, `lib/session.ts` |
| `/api/colegio/secciones` | GET | Todas las secciones activas del colegio (solo id, nombre, nivel y año): sirven de destino al trasladar. | `buzon_no_leidos`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/datos-docente.ts`, `lib/session.ts` |
| `/api/cuenta/clave` | POST | — | — | — | `lib/clave-inicial.ts`, `lib/supabase/admin.ts`, `lib/supabase/server.ts` |
| `/api/inicio` | GET | Todo lo que muestra la pantalla de inicio en UNA llamada: una sola comprobación de sesión y de docente, y las consultas en paralelo. | `buzon_no_leidos`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/datos-docente.ts`, `lib/session.ts` |
| `/api/me` | GET | — | `buzon_no_leidos`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/datos-docente.ts`, `lib/session.ts` |
| `/api/respaldo/bitacoras/[id]` | GET | Descarga el JSON de una bitácora tal como se guardó: su SHA-256 coincide con el del panel. | — | `bitacoras_ato`, `docentes` | `lib/respaldo.ts`, `lib/session.ts` |
| `/api/respaldo/bitacoras` | POST | — | `generar_bitacora_ato` | `docentes` | `lib/respaldo.ts`, `lib/session.ts` |
| `/api/respaldo/completo` | GET | — | `respaldo_completo` | `docentes` | `lib/respaldo.ts`, `lib/session.ts` |
| `/api/respaldo` | GET | Lista de bitácoras guardadas (sin su contenido) y últimas descargas del respaldo completo. | — | `bitacoras_ato`, `docentes`, `respaldos_descargas` | `lib/respaldo.ts`, `lib/session.ts` |
| `/api/sections` | GET | Secciones que el docente puede ver (RLS), con cuántos estudiantes vigentes y boletas tiene cada una. | `buzon_no_leidos`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/datos-docente.ts`, `lib/session.ts` |
| `/api/students/[id]/historial-ato` | GET | Historial ATO de un estudiante (consulta oculta). | `historial_ato_estudiante` | `docentes` | `lib/session.ts` |
| `/api/students/[id]` | PUT | El docente corrige los datos de contacto de un estudiante de sus secciones. | — | `docentes`, `estudiantes` | `lib/session.ts`, `lib/student-fields.ts` |
| `/api/students/buscar` | GET | Busca estudiantes de todo el colegio para trasladarlos. | `buscar_estudiantes` | `docentes` | `lib/session.ts` |
| `/api/students` | GET POST | Estudiantes con matrícula vigente en las secciones que el docente puede ver (RLS). | `buzon_no_leidos`, `crear_estudiante`, `secciones_con_conteos`, `secciones_del_colegio`, `secciones_para_elegir` | `asistencia_avisos`, `boletas`, `docentes`, `matriculas`, `respaldos_descargas` | `lib/datos-docente.ts`, `lib/session.ts`, `lib/student-fields.ts` |
| `/api/students/trasladar` | POST | — | `trasladar_estudiante` | `docentes` | `lib/session.ts` |
| `/auth/confirm` | GET | Destino del enlace del correo. | — | — | `lib/supabase/server.ts` |
| `/auth/signout` | POST | — | — | — | `lib/supabase/server.ts` |

## 3. Lógica y componentes

| Archivo | Para qué | Exporta | Usado por |
|---|---|---|---|
| `lib/admin.ts` | Solo deja pasar a un docente con es_admin. | `docentesDelColegio`, `estaBloqueado`, `requireAdmin`, `requireGestor`, `usuariosPorCorreo` | 6 archivos |
| `lib/asistencia-json.ts` | Archivo de asistencia (JSON) para cargar en el Registro Académico: Asistencia → «Cargar de Boletas». | `aMateriaExcel`, `FORMATO`, `juntarPartes`, `resumirGrupo`, `VERSION` | `app/api/apoyo/excel/route.ts`, `app/apoyo/page.tsx`, `app/components/descarga-registro.tsx` |
| `lib/asistencia.ts` | Registro de asistencia (REAC 2026): tipos y ayudas compartidas por las pantallas. | `contarLecciones`, `ESTADO_INFO`, `ESTADOS`, `fechaLarga`, `hhmm`, `horarioDe`, `hoyCR`, `leccionesOcupadas`, `letra`, `maxLecciones`, `nombrePeriodo`, `nombreRango`, `rangoDe`, `resumenLecciones`, `siguiente` | 8 archivos |
| `lib/ato-alertas.ts` | Catálogo de alertas de la Boleta de Alerta Temprana Oportuna. | `ATO_DIMENSIONES`, `ATO_ESTADOS` | `app/apoyo/page.tsx`, `app/page.tsx` |
| `lib/base-escolar.ts` | Machote de la base escolar JSON 1.0.0, el mismo que valida el Registro Académico MEP (copiado de academic-register/app/api/sections/import-base/route.ts). | `baseEscolarSchema`, `revisarBase` | `app/admin/base/page.tsx` |
| `lib/boleta-detalle.ts` | — | `aBoleta`, `leerBoleta`, `leerBoletaApoyo` | `app/api/boletas/[id]/excel/route.ts`, `app/api/boletas/[id]/route.ts`, `app/apoyo/page.tsx` |
| `lib/boleta-schema.ts` | Lo que la interfaz manda al guardar una boleta. | `aGuardarBoleta`, `boletaSchema` | `app/api/boletas/[id]/route.ts`, `app/api/boletas/route.ts` |
| `lib/clave-inicial.ts` | Palabras cortas y comunes, sin tildes ni ñ, fáciles de leer en voz alta y de escribir en un celular. | `CLAVE_ENTREGADA`, `CLAVE_PROPIA`, `contrasenaInicial`, `debeCambiarClave` | 6 archivos |
| `lib/datos-docente.ts` | Datos que muestran las pantallas del docente. | `datosMe`, `listarBoletas`, `listarEstudiantes`, `listarSecciones`, `seccionesColegio`, `seccionesElegibles` | 6 archivos |
| `lib/excel-asistencia.ts` | Respaldo de asistencia en Excel: una hoja «Contenido», y por cada materia la lista día por día y su resumen; al final, «Marcas» con cada tardía, ausencia,… | `armarLibro`, `resumirRango` | `app/api/apoyo/excel/route.ts`, `app/api/asistencia/excel/route.ts`, `lib/asistencia-json.ts` |
| `lib/faltas-reac.ts` | Categorías de faltas del REAC 2026 (MEP, artículos 152–157) y sus colores. | `CATEGORIAS`, `COLOR_CATEGORIA` | `app/familia/page.tsx`, `app/incidencias/page.tsx` |
| `lib/respaldo.ts` | Bitácora mensual y respaldo completo: solo el administrador y los docentes con "Respaldo". | `DIAS_AVISO_RESPALDO`, `diasDesde`, `nombreBitacora`, `requireRespaldo`, `sinCache` | 5 archivos |
| `lib/secciones.ts` | Forma común de una sección embebida desde Supabase: secciones(id, nombre, niveles(nombre), anios_lectivos(anio)). | `datosSeccion`, `SECCION_EMBEBIDA` | `lib/boleta-detalle.ts`, `lib/datos-docente.ts` |
| `lib/session.ts` | — | `errorJson`, `fecha`, `requireDocente`, `todas` | 27 archivos |
| `lib/student-fields.ts` | Campos del estudiante que muestra la app. | `aStudent`, `EMPTY_STUDENT`, `ESTUDIANTE_COLUMNAS`, `nuevoEstudianteSchema`, `STUDENT_FIELDS`, `studentContactSchema` | `app/api/students/[id]/route.ts`, `app/api/students/route.ts`, `app/page.tsx`, `lib/datos-docente.ts` |
| `lib/supabase/admin.ts` | Cliente con la clave SECRETA de Supabase. | `createAdminClient` | `app/api/cuenta/clave/route.ts`, `lib/admin.ts` |
| `lib/supabase/client.ts` | Cliente para componentes que corren en el navegador. | `createClient` | 14 archivos |
| `lib/supabase/env.ts` | Variables públicas de Supabase. | `assertSupabaseEnv`, `SUPABASE_KEY`, `SUPABASE_URL` | `lib/supabase/admin.ts`, `lib/supabase/client.ts`, `lib/supabase/proxy.ts`, `lib/supabase/server.ts` |
| `lib/supabase/proxy.ts` | — | `updateSession` | `proxy.ts` |
| `lib/supabase/server.ts` | Cliente para rutas API y componentes de servidor. | `createClient` | 6 archivos |
| `proxy.ts` | — | `config`, `proxy` | — |
| `app/admin/estado-supabase.tsx` | Sección "ESTADO DE SUPABASE" del panel de administración. | `EstadoSupabase` | `app/admin/page.tsx` |
| `app/components/admin-atajos.tsx` | Ventana de «Atajos» solo para el administrador (se abre desde el menú, en «Más», o con Alt + A), con todos los atajos y rutas de la app (crear, día a día, grupos,… | `AdminAtajos` | `app/components/app-shell.tsx` |
| `app/components/app-shell.tsx` | Marco común de la app del docente, con el diseño del Registro Académico (estilo «Azul espacial»): franja de arriba en las pantallas, bienvenida grande en el inicio y… | `AppShell` | 12 archivos |
| `app/components/barra-rueda.ts` | La barra gira como una rueda: el botón bajo el cursor se acerca y los demás ceden espacio. | `useBarraRueda` | `app/components/app-shell.tsx` |
| `app/components/descarga-registro.tsx` | — | `DescargaRegistro` | `app/components/mis-secciones.tsx`, `app/soporte/page.tsx` |
| `app/components/mis-secciones.tsx` | — | `MisSecciones` | `app/page.tsx` |
| `app/components/modulos.ts` | — | `INICIO`, `modulosColegio`, `puedeMover`, `TARJETAS`, `tarjetasDe`, `TUTORIAL` | `app/components/app-shell.tsx`, `app/page.tsx` |
| `app/components/por-grado.tsx` | Agrupa por grado sin cambiar el orden en que vienen (la base ya los ordena de 7.º a 12.º). | `agrupar`, `PorGrado` | 5 archivos |
| `app/cuenta/cuenta-form.tsx` | «Mi contraseña»: cada docente o familia cambia la suya. | `CuentaForm` | `app/cuenta/page.tsx` |
| `app/login/login-form.tsx` | Entrada con un solo campo «Correo o cédula» y contraseña. | `LoginForm` | `app/login/page.tsx` |
| `app/tutorial/para-empezar.tsx` | Franja del inicio para quien empieza: el paso que sigue y la línea corta. | `ParaEmpezar` | `app/page.tsx` |
| `app/tutorial/pasos.ts` | La línea del tutorial: qué va primero y qué depende de qué. | `esSoporte`, `ordenar`, `usePasos` | `app/tutorial/page.tsx`, `app/tutorial/para-empezar.tsx` |

## 4. Funciones públicas de la base

| Función | Última definición | Tablas que toca | Quién la llama |
|---|---|---|---|
| `abrir_sesion` | `20261226221717_matematica_fae_un_docente.sql:117` (lógica privada) | `asignacion_estudiantes`, `asignaciones`, `asistencia_ajustes`, `asistencia_lista`, `asistencia_sesiones`, `bloques_horario`, `docentes`, `estudiantes`, `materias`, `matriculas` | `app/asistencia/page.tsx` |
| `agregar_a_sesion` | `20261215153723_asistencia_y_ato_automatico.sql:932` (lógica privada) | `asistencia_lista`, `asistencia_sesiones`, `docentes`, `matriculas` | `app/asistencia/page.tsx` |
| `anular_incidencia` | `20261216173040_incidencias_reac.sql:152` (lógica privada) | `docente_seccion`, `docentes`, `estudiantes`, `incidencias`, `matriculas`, `secciones` | `app/incidencias/page.tsx` |
| `apoyo_boletas` | `20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:59` (lógica privada) | `anios_lectivos`, `boleta_alertas`, `boletas`, `contactos_familia`, `docentes`, `estudiantes`, `niveles`, `plan_acciones`, `secciones` | `app/apoyo/page.tsx`, `lib/boleta-detalle.ts` |
| `apoyo_estudiantes` | `20261228200505_docentes_de_apoyo.sql:72` (lógica privada) | `docentes`, `estudiantes`, `matriculas` | `app/apoyo/page.tsx` |
| `apoyo_secciones` | `20261228200505_docentes_de_apoyo.sql:57` (lógica privada) | `docentes`, `matriculas`, `niveles`, `secciones` | `app/apoyo/page.tsx` |
| `asignar_materia` | `20261219225448_soporte_cierra_autoasignacion.sql:45` (lógica privada) | `asignaciones`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `materias`, `secciones` | — |
| `buscar_estudiantes` | `20261213205301_traslados_y_nuevos_estudiantes.sql:59` (lógica privada) | `docentes`, `estudiantes`, `matriculas`, `secciones` | `app/api/students/buscar/route.ts`, `app/apoyo/page.tsx`, `app/soporte/page.tsx` |
| `buzon_difundir` | `20261217203508_mensajes_predeterminados_y_difusion.sql:290` (lógica privada) | `buzon_difusion_destinos`, `buzon_difusion_secciones`, `buzon_difusiones`, `buzon_plantilla_versiones`, `buzon_plantillas`, `docente_seccion`, `docentes`, `encargado_estudiante`, `encargados`, `matriculas`, `secciones` | — |
| `buzon_escribir` | `20261215163227_encargados_y_buzon.sql:377` (lógica privada) | `buzon_ajustes`, `buzon_hilos`, `buzon_mensajes`, `docente_seccion`, `docentes`, `encargado_estudiante`, `encargados`, `estudiantes`, `matriculas`, `secciones` | `app/buzon/page.tsx` |
| `buzon_escribir_plantilla` | `20261217203508_mensajes_predeterminados_y_difusion.sql:238` (lógica privada) | `buzon_hilos`, `buzon_mensajes`, `buzon_plantilla_versiones`, `buzon_plantillas`, `docente_seccion`, `docentes`, `encargado_estudiante`, `encargados`, `estudiantes`, `matriculas`, `secciones` | — |
| `buzon_hilo` | `20261215163227_encargados_y_buzon.sql:472` (lógica privada) | `buzon_hilos`, `buzon_mensajes`, `docentes`, `encargados`, `estudiantes` | `app/buzon/page.tsx`, `app/familia/page.tsx` |
| `buzon_mis_difusiones` | `20261217203508_mensajes_predeterminados_y_difusion.sql:337` (lógica privada) | `buzon_difusion_destinos`, `buzon_difusion_secciones`, `buzon_difusiones`, `buzon_plantilla_versiones`, `buzon_plantillas`, `docentes`, `secciones` | — |
| `buzon_mis_hilos` | `20261215163227_encargados_y_buzon.sql:442` (lógica privada) | `buzon_ajustes`, `buzon_hilos`, `buzon_mensajes`, `docentes`, `encargados`, `estudiantes` | `app/buzon/page.tsx`, `app/familia/page.tsx`, `app/tutorial/pasos.ts` |
| `buzon_no_leidos` | `20261215163227_encargados_y_buzon.sql:494` (lógica privada) | `buzon_hilos`, `buzon_mensajes`, `docentes`, `encargados` | `lib/datos-docente.ts` |
| `buzon_plantilla_activar` | `20261217203508_mensajes_predeterminados_y_difusion.sql:437` (lógica privada) | `buzon_plantillas`, `docentes` | — |
| `buzon_plantilla_guardar` | `20261217203508_mensajes_predeterminados_y_difusion.sql:406` (lógica privada) | `buzon_plantilla_versiones`, `buzon_plantillas`, `docentes` | — |
| `buzon_plantillas_disponibles` | `20261217203508_mensajes_predeterminados_y_difusion.sql:221` (lógica privada) | `buzon_plantilla_versiones`, `buzon_plantillas`, `docentes` | — |
| `buzon_responder` | `20261215163227_encargados_y_buzon.sql:412` (lógica privada) | `buzon_ajustes`, `buzon_hilos`, `buzon_mensajes`, `encargados` | `app/familia/page.tsx` |
| `cambiar_ajustes_buzon` | `20261215163227_encargados_y_buzon.sql:261` (lógica privada) | `buzon_ajustes`, `docentes` | `app/admin/encargados/page.tsx` |
| `cambiar_lecciones` | `20261215153723_asistencia_y_ato_automatico.sql:710` (lógica privada) | `asistencia_sesiones`, `docentes` | — |
| `cambiar_periodo` | `20261215153723_asistencia_y_ato_automatico.sql:599` (lógica privada) | `asistencia_ajustes`, `docentes` | `app/asistencia/page.tsx` |
| `cerrar_sesion` | `20261215153723_asistencia_y_ato_automatico.sql:821` (lógica privada) | `asignaciones`, `asistencia_ato_disparos`, `asistencia_avisos`, `asistencia_excepciones`, `asistencia_lista`, `asistencia_sesiones`, `boleta_alertas`, `boletas`, `docente_seccion`, `docentes`, `estudiantes`, `materias`, `secciones` | `app/asistencia/page.tsx` |
| `crear_estudiante` | `20261213205301_traslados_y_nuevos_estudiantes.sql:132` (lógica privada) | `docentes`, `estudiantes`, `matriculas`, `secciones` | `app/api/students/route.ts` |
| `definir_grupo` | `20261215153723_asistencia_y_ato_automatico.sql:578` (lógica privada) | `asignacion_estudiantes`, `asignaciones`, `docentes`, `matriculas` | `app/asistencia/page.tsx` |
| `detalle_sesion` | `20261215153723_asistencia_y_ato_automatico.sql:948` (lógica privada) | `asistencia_ato_disparos`, `asistencia_excepciones`, `asistencia_justif_docente`, `asistencia_lista`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `estudiantes`, `materias`, `matriculas`, `secciones` | `app/api/asistencia/excel/route.ts`, `app/asistencia/page.tsx`, `app/soporte/page.tsx` |
| `elegir_seccion` | `20261219225448_soporte_cierra_autoasignacion.sql:21` (lógica privada) | `docente_seccion`, `docentes`, `secciones` | — |
| `eliminar_sesion` | `20261215153723_asistencia_y_ato_automatico.sql:917` (lógica privada) | `asistencia_sesiones`, `docentes` | `app/asistencia/page.tsx` |
| `encargado_de` | `20261215163227_encargados_y_buzon.sql:360` (lógica privada) | `docente_seccion`, `docentes`, `encargado_estudiante`, `encargados`, `estudiantes`, `matriculas`, `secciones` | `app/buzon/page.tsx` |
| `encargados_del_colegio` | `20261215163227_encargados_y_buzon.sql:153` (lógica privada) | `docentes`, `encargado_estudiante`, `encargados`, `estudiantes`, `matriculas`, `niveles`, `secciones` | `app/admin/encargados/page.tsx` |
| `estado_encargado` | `20261215163227_encargados_y_buzon.sql:246` (lógica privada) | `docentes`, `encargados` | `app/admin/encargados/page.tsx` |
| `exportar_asistencia` | `20261228200505_docentes_de_apoyo.sql:85` (lógica privada) | `anios_lectivos`, `asignaciones`, `asistencia_excepciones`, `asistencia_justif_docente`, `asistencia_lista`, `asistencia_sesiones`, `docentes`, `estudiantes`, `instituciones`, `materias`, `niveles`, `secciones` | `app/api/apoyo/excel/route.ts`, `app/apoyo/page.tsx`, `app/components/descarga-registro.tsx` |
| `familia_asistencia` | `20261215163227_encargados_y_buzon.sql:309` (lógica privada) | `asistencia_excepciones`, `asistencia_lista`, `asistencia_sesiones`, `encargado_estudiante`, `encargados`, `materias` | `app/familia/page.tsx` |
| `familia_ausencias` | `20261215163227_encargados_y_buzon.sql:337` (lógica privada) | `asistencia_excepciones`, `asistencia_sesiones`, `encargado_estudiante`, `encargados`, `materias` | `app/familia/page.tsx` |
| `familia_difusion_leer` | `20261217203508_mensajes_predeterminados_y_difusion.sql:385` (lógica privada) | `buzon_difusion_destinos`, `encargados` | — |
| `familia_difusiones` | `20261217203508_mensajes_predeterminados_y_difusion.sql:363` (lógica privada) | `buzon_difusion_destinos`, `buzon_difusiones`, `buzon_plantilla_versiones`, `encargados`, `estudiantes`, `secciones` | — |
| `familia_difusiones_no_leidas` | `20261217203508_mensajes_predeterminados_y_difusion.sql:397` (lógica privada) | `buzon_difusion_destinos`, `encargados` | — |
| `familia_incidencias` | `20261216173040_incidencias_reac.sql:178` (lógica privada) | `encargado_estudiante`, `encargados`, `faltas_reac`, `incidencias` | `app/familia/page.tsx` |
| `familia_yo` | `20261215163227_encargados_y_buzon.sql:280` (lógica privada) | `asistencia_ajustes`, `buzon_ajustes`, `encargado_estudiante`, `encargados`, `estudiantes`, `instituciones`, `matriculas`, `secciones` | `app/familia/page.tsx`, `app/page.tsx` |
| `generar_bitacora_ato` | `20261214152905_bitacora_respaldo_e_historial_ato.sql:171` (lógica privada) | `ato_indicadores`, `bitacoras_ato`, `boleta_alertas`, `boletas`, `contactos_familia`, `docentes`, `estudiantes`, `instituciones`, `niveles`, `plan_acciones`, `secciones` | `app/api/respaldo/bitacoras/route.ts` |
| `guardar_asistencia` | `20261215153723_asistencia_y_ato_automatico.sql:672` (lógica privada) | `asistencia_excepciones`, `asistencia_lista`, `asistencia_sesiones`, `docentes` | `app/asistencia/page.tsx` |
| `guardar_boleta` | `20261213175009_guardar_boleta.sql:14` | `boleta_alertas`, `boletas`, `contactos_familia`, `docentes`, `plan_acciones` | `app/api/boletas/[id]/route.ts`, `app/api/boletas/route.ts` |
| `guardar_encargado` | `20261215163227_encargados_y_buzon.sql:183` (lógica privada) | `docentes`, `encargado_estudiante`, `encargados`, `estudiantes` | `app/admin/encargados/page.tsx` |
| `historial_ato_estudiante` | `20261214152905_bitacora_respaldo_e_historial_ato.sql:250` (lógica privada) | `anios_lectivos`, `boleta_alertas`, `boletas`, `docentes`, `estudiantes`, `niveles`, `secciones` | `app/api/students/[id]/historial-ato/route.ts` |
| `importar_base` | `20261213211357_importar_base_escolar.sql:34` (lógica privada) | `anios_lectivos`, `boleta_alertas`, `boletas`, `contactos_familia`, `docente_seccion`, `docentes`, `estudiantes`, `instituciones`, `matriculas`, `niveles`, `plan_acciones`, `secciones` | `app/admin/base/page.tsx` |
| `importar_catalogo` | `20261215153723_asistencia_y_ato_automatico.sql:406` (lógica privada) | `bloques_horario`, `docentes`, `materias`, `niveles`, `plan_estudios` | `app/admin/catalogo/page.tsx` |
| `justificar_ausencia` | `20261215153723_asistencia_y_ato_automatico.sql:859` (lógica privada) | `asistencia_excepciones`, `asistencia_sesiones`, `docentes` | `app/asistencia/page.tsx`, `app/soporte/page.tsx` |
| `justificar_en_mi_registro` | `20261215153723_asistencia_y_ato_automatico.sql:888` (lógica privada) | `asistencia_excepciones`, `asistencia_justif_docente`, `asistencia_sesiones`, `docentes` | `app/asistencia/page.tsx` |
| `marcar_avisos_leidos` | `20261215153723_asistencia_y_ato_automatico.sql:1100` (lógica privada) | `asistencia_avisos`, `docentes` | `app/asistencia/page.tsx` |
| `materias_de_seccion` | `20261215153723_asistencia_y_ato_automatico.sql:484` (lógica privada) | `asignaciones`, `docente_seccion`, `docentes`, `materias`, `plan_estudios`, `secciones` | — |
| `mis_asignaciones` | `20261226221717_matematica_fae_un_docente.sql:48` (lógica privada) | `asignacion_estudiantes`, `asignaciones`, `asistencia_ajustes`, `asistencia_sesiones`, `docentes`, `materias`, `matriculas`, `niveles`, `plan_estudios`, `secciones` | `app/api/asistencia/excel/route.ts`, `app/asistencia/page.tsx`, `app/components/mis-secciones.tsx`, `app/tutorial/pasos.ts` |
| `mis_avisos` | `20261215153723_asistencia_y_ato_automatico.sql:1086` (lógica privada) | `asistencia_avisos`, `docentes` | `app/asistencia/page.tsx` |
| `quitar_encargado` | `20261215163227_encargados_y_buzon.sql:230` (lógica privada) | `docentes`, `encargado_estudiante` | `app/admin/encargados/page.tsx` |
| `reabrir_sesion` | `20261215153723_asistencia_y_ato_automatico.sql:836` (lógica privada) | `asistencia_sesiones`, `docentes` | `app/asistencia/page.tsx` |
| `registrar_incidencia` | `20261216173040_incidencias_reac.sql:101` (lógica privada) | `boletas`, `docente_seccion`, `docentes`, `estudiantes`, `faltas_reac`, `incidencias`, `matriculas`, `secciones` | `app/incidencias/page.tsx` |
| `respaldo_completo` | `20261219225448_soporte_cierra_autoasignacion.sql:77` (lógica privada) | `anios_lectivos`, `asignacion_estudiantes`, `asignaciones`, `asistencia_ajustes`, `asistencia_ato_disparos`, `asistencia_avisos`, `asistencia_excepciones`, `asistencia_historial`, `asistencia_justif_docente`, `asistencia_lista`, `asistencia_sesiones`, `ato_indicadores`, `bitacoras_ato`, `bloques_horario`, `boleta_alertas`, `boletas`, `buzon_ajustes`, `buzon_difusion_destinos`, `buzon_difusion_secciones`, `buzon_difusiones`, `buzon_hilos`, `buzon_mensajes`, `buzon_plantilla_versiones`, `buzon_plantillas`, `contactos_familia`, `docente_seccion`, `docentes`, `encargado_estudiante`, `encargados`, `estudiantes`, `faltas_reac`, `incidencias`, `instituciones`, `materias`, `matriculas`, `niveles`, `plan_acciones`, `plan_estudios`, `respaldos_descargas`, `secciones`, `soporte_secciones` | `app/api/respaldo/completo/route.ts` |
| `resumen_asistencia` | `20261215153723_asistencia_y_ato_automatico.sql:1041` (lógica privada) | `asignaciones`, `asistencia_excepciones`, `asistencia_justif_docente`, `asistencia_lista`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `estudiantes`, `materias`, `secciones` | `app/api/asistencia/excel/route.ts`, `app/asistencia/page.tsx`, `app/soporte/page.tsx` |
| `secciones_con_conteos` | `20261217182823_secciones_con_conteos.sql:5` | `anios_lectivos`, `boletas`, `matriculas`, `niveles`, `secciones` | `lib/datos-docente.ts` |
| `secciones_del_colegio` | `20261213205301_traslados_y_nuevos_estudiantes.sql:47` (lógica privada) | `anios_lectivos`, `docentes`, `niveles`, `secciones` | `lib/datos-docente.ts` |
| `secciones_para_elegir` | `20261213215217_docentes_eligen_secciones.sql:11` (lógica privada) | `docente_seccion`, `docentes`, `matriculas`, `niveles`, `secciones` | `app/tutorial/pasos.ts`, `lib/datos-docente.ts` |
| `sesiones_de` | `20261226221717_matematica_fae_un_docente.sql:168` (lógica privada) | `asignaciones`, `asistencia_excepciones`, `asistencia_lista`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `materias`, `secciones` | `app/api/asistencia/excel/route.ts`, `app/asistencia/page.tsx`, `app/soporte/page.tsx` |
| `soporte_asignaciones_docente` | `20261226221717_matematica_fae_un_docente.sql:209` (lógica privada) | `asignaciones`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `materias`, `niveles`, `secciones` | `app/soporte/page.tsx` |
| `soporte_asignar_materia` | `20261219223755_panel_soporte.sql:243` (lógica privada) | `asignaciones`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `materias`, `secciones` | `app/soporte/page.tsx` |
| `soporte_asignar_seccion` | `20261219223755_panel_soporte.sql:216` (lógica privada) | `asignaciones`, `docente_seccion`, `docentes`, `materias`, `secciones` | `app/soporte/page.tsx` |
| `soporte_asistencia_seccion` | `20261226221717_matematica_fae_un_docente.sql:103` (lógica privada) | `asignacion_estudiantes`, `asignaciones`, `asistencia_ajustes`, `asistencia_sesiones`, `docentes`, `materias`, `matriculas`, `niveles`, `plan_estudios`, `secciones` | `app/soporte/page.tsx` |
| `soporte_crear_materia` | `20261219223755_panel_soporte.sql:293` (lógica privada) | `docentes`, `materias` | `app/soporte/page.tsx` |
| `soporte_docentes` | `20261226221717_matematica_fae_un_docente.sql:188` (lógica privada) | `asignaciones`, `docente_seccion`, `docentes`, `materias`, `secciones` | `app/soporte/page.tsx`, `app/tutorial/pasos.ts` |
| `soporte_editar_materia` | `20261219223755_panel_soporte.sql:319` (lógica privada) | `asignaciones`, `docentes`, `materias` | `app/soporte/page.tsx` |
| `soporte_fijar_materias` | `20261228195100_materias_del_docente.sql:19` (lógica privada) | `docentes`, `materias` | `app/soporte/page.tsx` |
| `soporte_materias` | `20261219223755_panel_soporte.sql:165` (lógica privada) | `asignaciones`, `docentes`, `materias`, `plan_estudios` | `app/soporte/page.tsx`, `app/tutorial/pasos.ts` |
| `soporte_materias_docentes` | `20261228195100_materias_del_docente.sql:9` (lógica privada) | `docentes` | `app/soporte/page.tsx` |
| `soporte_secciones` | `20261219223755_panel_soporte.sql:82` (lógica privada) | `asignaciones`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `matriculas`, `niveles`, `secciones`, `soporte_secciones` | `app/soporte/page.tsx`, `app/tutorial/pasos.ts` |
| `soporte_secciones_elegir` | `20261219223755_panel_soporte.sql:107` (lógica privada) | `asignaciones`, `asistencia_sesiones`, `docente_seccion`, `docentes`, `matriculas`, `niveles`, `secciones`, `soporte_secciones` | `app/soporte/page.tsx` |
| `trasladar_estudiante` | `20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:7` (lógica privada) | `boletas`, `docentes`, `estudiantes`, `matriculas`, `secciones` | `app/api/students/trasladar/route.ts`, `app/soporte/page.tsx` |

## 5. Tablas

| Tabla | Se crea en | Archivos que la leen directo | Funciones que la usan |
|---|---|---|---|
| `anios_lectivos` | `20261213170430_esquema_inicial.sql:27` | — | `private.apoyo_boletas`, `private.exportar_asistencia`, `private.historial_ato_estudiante`, `private.importar_base`, `private.respaldo_completo`, `private.secciones_del_colegio`, `public.secciones_con_conteos` |
| `asignacion_estudiantes` | `20261215153723_asistencia_y_ato_automatico.sql:90` | `app/asistencia/page.tsx` | `private.abrir_sesion`, `private.definir_grupo`, `private.mis_asignaciones`, `private.respaldo_completo` |
| `asignaciones` | `20261215153723_asistencia_y_ato_automatico.sql:76` | — | `private.abrir_sesion`, `private.asignacion_principal`, `private.asignaciones_unidas`, `private.asignar_materia`, `private.definir_grupo`, `private.exportar_asistencia`, `private.materias_de_seccion`, `private.mis_asignaciones`, `private.mis_asignaciones_visibles`, `private.puedo_ver_asignacion`, `private.racha_ausente`, `private.respaldo_completo`, `private.resumen_asistencia`, `private.revisar_ato_sesion`, `private.soporte_asignaciones_docente`, `private.soporte_asignar_materia`, `private.soporte_asignar_seccion`, `private.soporte_docentes`, `private.soporte_editar_materia`, `private.soporte_materias`, `private.soporte_secciones` |
| `asistencia_ajustes` | `20261215153723_asistencia_y_ato_automatico.sql:129` | — | `private.cambiar_periodo`, `private.periodo_del_colegio`, `private.respaldo_completo` |
| `asistencia_ato_disparos` | `20261215153723_asistencia_y_ato_automatico.sql:214` | — | `private.detalle_sesion`, `private.respaldo_completo`, `private.revisar_ato_sesion` |
| `asistencia_avisos` | `20261215153723_asistencia_y_ato_automatico.sql:196` | `lib/datos-docente.ts` | `private.marcar_avisos_leidos`, `private.mis_avisos`, `private.respaldo_completo`, `private.revisar_ato_sesion` |
| `asistencia_excepciones` | `20261215153723_asistencia_y_ato_automatico.sql:146` | `app/api/asistencia/excel/route.ts` | `private.asistencia_sesion_antes`, `private.ausente_en`, `private.detalle_sesion`, `private.exportar_asistencia`, `private.familia_asistencia`, `private.familia_ausencias`, `private.guardar_asistencia`, `private.justificar_ausencia`, `private.justificar_en_mi_registro`, `private.respaldo_completo`, `private.resumen_asistencia`, `private.sesiones_de` |
| `asistencia_historial` | `20261215153723_asistencia_y_ato_automatico.sql:178` | — | `private.asistencia_exc_despues`, `private.asistencia_lista_despues`, `private.asistencia_sesion_despues`, `private.respaldo_completo` |
| `asistencia_justif_docente` | `20261215153723_asistencia_y_ato_automatico.sql:165` | `app/api/asistencia/excel/route.ts` | `private.detalle_sesion`, `private.exportar_asistencia`, `private.justificar_en_mi_registro`, `private.respaldo_completo`, `private.resumen_asistencia` |
| `asistencia_lista` | `20261215153723_asistencia_y_ato_automatico.sql:137` | `app/api/asistencia/excel/route.ts` | `private.abrir_sesion`, `private.agregar_a_sesion`, `private.detalle_sesion`, `private.exportar_asistencia`, `private.familia_asistencia`, `private.guardar_asistencia`, `private.racha_ausente`, `private.respaldo_completo`, `private.resumen_asistencia`, `private.revisar_ato_sesion`, `private.sesiones_de` |
| `asistencia_sesiones` | `20261215153723_asistencia_y_ato_automatico.sql:100` | — | `private.abrir_sesion`, `private.asignar_materia`, `private.asistencia_exc_antes`, `private.ausente_en`, `private.cambiar_lecciones`, `private.cerrar_sesion`, `private.detalle_sesion`, `private.eliminar_sesion`, `private.exportar_asistencia`, `private.familia_asistencia`, `private.familia_ausencias`, `private.justificar_ausencia`, `private.justificar_en_mi_registro`, `private.mis_asignaciones`, `private.mis_sesiones`, `private.puedo_ver_sesion`, `private.racha_ausente`, `private.reabrir_sesion`, `private.respaldo_completo`, `private.resumen_asistencia`, `private.revisar_ato_sesion`, `private.sesion_editable`, `private.sesiones_de`, `private.soporte_asignaciones_docente`, `private.soporte_asignar_materia`, `private.soporte_secciones` |
| `ato_indicadores` | `20261213170430_esquema_inicial.sql:124` | `app/api/admin/estado-supabase/route.ts` | `private.armar_bitacora_ato`, `private.respaldo_completo` |
| `bitacoras_ato` | `20261214152905_bitacora_respaldo_e_historial_ato.sql:26` | `app/api/respaldo/bitacoras/[id]/route.ts`, `app/api/respaldo/route.ts` | `private.generar_bitacoras_automaticas`, `private.guardar_bitacora_ato`, `private.respaldo_completo` |
| `bloques_horario` | `20261215153723_asistencia_y_ato_automatico.sql:63` | `app/asistencia/page.tsx` | `private.abrir_sesion`, `private.importar_catalogo`, `private.respaldo_completo` |
| `boleta_alertas` | `20261213170430_esquema_inicial.sql:148` | — | `private.apoyo_boletas`, `private.armar_bitacora_ato`, `private.historial_ato_estudiante`, `private.importar_base`, `private.respaldo_completo`, `private.revisar_ato_sesion`, `public.guardar_boleta` |
| `boletas` | `20261213170430_esquema_inicial.sql:130` | `app/api/boletas/[id]/route.ts`, `lib/boleta-detalle.ts`, `lib/datos-docente.ts` | `private.apoyo_boletas`, `private.armar_bitacora_ato`, `private.historial_ato_estudiante`, `private.importar_base`, `private.mis_boletas`, `private.puedo_ver_boleta`, `private.registrar_incidencia`, `private.respaldo_completo`, `private.revisar_ato_sesion`, `private.trasladar_estudiante`, `public.guardar_boleta`, `public.secciones_con_conteos` |
| `buzon_ajustes` | `20261215163227_encargados_y_buzon.sql:58` | `app/admin/encargados/page.tsx` | `private.buzon_escribir`, `private.buzon_mis_hilos`, `private.buzon_responder`, `private.cambiar_ajustes_buzon`, `private.familia_yo`, `private.respaldo_completo` |
| `buzon_difusion_destinos` | `20261217203508_mensajes_predeterminados_y_difusion.sql:89` | — | `private.buzon_difundir`, `private.buzon_mis_difusiones`, `private.familia_difusion_leer`, `private.familia_difusiones`, `private.familia_difusiones_no_leidas`, `private.respaldo_completo` |
| `buzon_difusion_secciones` | `20261217203508_mensajes_predeterminados_y_difusion.sql:80` | — | `private.buzon_difundir`, `private.buzon_mis_difusiones`, `private.respaldo_completo` |
| `buzon_difusiones` | `20261217203508_mensajes_predeterminados_y_difusion.sql:67` | — | `private.buzon_difundir`, `private.buzon_mis_difusiones`, `private.familia_difusiones`, `private.respaldo_completo` |
| `buzon_hilos` | `20261215163227_encargados_y_buzon.sql:66` | — | `private.buzon_escribir`, `private.buzon_escribir_plantilla`, `private.buzon_hilo`, `private.buzon_mis_hilos`, `private.buzon_no_leidos`, `private.buzon_responder`, `private.respaldo_completo` |
| `buzon_mensajes` | `20261215163227_encargados_y_buzon.sql:80` | — | `private.buzon_escribir`, `private.buzon_escribir_plantilla`, `private.buzon_hilo`, `private.buzon_mis_hilos`, `private.buzon_no_leidos`, `private.buzon_responder`, `private.respaldo_completo` |
| `buzon_plantilla_versiones` | `20261217203508_mensajes_predeterminados_y_difusion.sql:45` | — | `private.buzon_mis_difusiones`, `private.buzon_plantilla_guardar`, `private.buzon_plantilla_vigente`, `private.familia_difusiones`, `private.respaldo_completo` |
| `buzon_plantillas` | `20261217203508_mensajes_predeterminados_y_difusion.sql:31` | — | `private.buzon_mis_difusiones`, `private.buzon_plantilla_activar`, `private.buzon_plantilla_guardar`, `private.buzon_plantilla_vigente`, `private.buzon_plantillas_disponibles`, `private.buzon_version_guardia`, `private.respaldo_completo` |
| `contactos_familia` | `20261213170430_esquema_inicial.sql:166` | — | `private.apoyo_boletas`, `private.armar_bitacora_ato`, `private.importar_base`, `private.respaldo_completo`, `public.guardar_boleta` |
| `docente_seccion` | `20261213170430_esquema_inicial.sql:81` | — | `private.elegir_seccion`, `private.importar_base`, `private.mis_secciones`, `private.puedo_ver_seccion`, `private.respaldo_completo`, `private.revisar_ato_sesion`, `private.secciones_para_elegir`, `private.secciones_que_guio`, `private.soporte_asignaciones_docente`, `private.soporte_asignar_materia`, `private.soporte_asignar_seccion`, `private.soporte_docentes`, `private.soporte_secciones`, `private.soy_guia_de` |
| `docentes` | `20261213170430_esquema_inicial.sql:50` | `app/api/admin/docentes/route.ts`, `app/api/admin/estado-supabase/route.ts`, `app/api/admin/permisos/route.ts`, `app/incidencias/page.tsx`, `lib/admin.ts`, `lib/datos-docente.ts`, `lib/session.ts` | `private.apoyo_secciones`, `private.armar_bitacora_ato`, `private.asignacion_principal`, `private.buzon_difundir`, `private.buzon_escribir_plantilla`, `private.buzon_hilo`, `private.buzon_mis_hilos`, `private.colegios_que_administro`, `private.colegios_que_supervisan`, `private.detalle_sesion`, `private.docente_actual`, `private.exportar_asistencia`, `private.guardar_bitacora_ato`, `private.historial_ato_estudiante`, `private.importar_base`, `private.materias_de_seccion`, `private.mi_docente_id`, `private.mi_institucion_id`, `private.mis_asignaciones`, `private.mis_secciones`, `private.puedo_respaldar`, `private.puedo_ver_seccion`, `private.respaldo_completo`, `private.secciones_para_elegir`, `private.secciones_que_guio`, `private.soporte_actual`, `private.soporte_asignaciones_docente`, `private.soporte_docentes`, `private.soporte_fijar_materias`, `private.soporte_materias_docentes`, `private.soporte_secciones`, `private.soporte_validar`, `private.soy_admin_de`, `private.soy_apoyo`, `private.soy_auxiliar_de`, `private.soy_guia_de`, `private.soy_soporte`, `private.vincular_docente`, `public.guardar_boleta` |
| `encargado_estudiante` | `20261215163227_encargados_y_buzon.sql:40` | `app/tutorial/pasos.ts` | `private.buzon_difundir`, `private.encargado_de`, `private.encargado_vigente`, `private.encargados_del_colegio`, `private.es_mi_estudiante`, `private.familia_yo`, `private.guardar_encargado`, `private.quitar_encargado`, `private.respaldo_completo` |
| `encargados` | `20261215163227_encargados_y_buzon.sql:22` | `app/api/admin/encargados/cuentas/route.ts` | `private.buzon_difundir`, `private.buzon_hilo`, `private.buzon_mis_hilos`, `private.encargado_de`, `private.encargado_vigente`, `private.encargados_del_colegio`, `private.estado_encargado`, `private.familia_yo`, `private.guardar_encargado`, `private.mi_encargado_id`, `private.respaldo_completo`, `private.vincular_encargado` |
| `estudiantes` | `20261213170430_esquema_inicial.sql:88` | `app/api/students/[id]/route.ts` | `private.abrir_sesion`, `private.apoyo_boletas`, `private.apoyo_estudiantes`, `private.armar_bitacora_ato`, `private.buscar_estudiantes`, `private.buzon_escribir_plantilla`, `private.buzon_hilo`, `private.buzon_mis_hilos`, `private.crear_estudiante`, `private.detalle_sesion`, `private.encargados_del_colegio`, `private.exportar_asistencia`, `private.familia_difusiones`, `private.familia_yo`, `private.guardar_encargado`, `private.historial_ato_estudiante`, `private.importar_base`, `private.mis_estudiantes`, `private.puedo_ver_estudiante`, `private.registrar_incidencia`, `private.respaldo_completo`, `private.resumen_asistencia`, `private.revisar_ato_sesion`, `private.trasladar_estudiante` |
| `faltas_reac` | `20261216173040_incidencias_reac.sql:20` | `app/incidencias/page.tsx` | `private.familia_incidencias`, `private.registrar_incidencia`, `private.respaldo_completo` |
| `incidencias` | `20261216173040_incidencias_reac.sql:74` | `app/incidencias/page.tsx` | `private.anular_incidencia`, `private.familia_incidencias`, `private.registrar_incidencia`, `private.respaldo_completo` |
| `instituciones` | `20261213170430_esquema_inicial.sql:12` | `app/api/admin/estado-supabase/route.ts` | `private.armar_bitacora_ato`, `private.exportar_asistencia`, `private.familia_yo`, `private.generar_bitacoras_automaticas`, `private.importar_base`, `private.respaldo_completo` |
| `materias` | `20261215153723_asistencia_y_ato_automatico.sql:38` | — | `private.asignacion_principal`, `private.asignaciones_unidas`, `private.asignar_materia`, `private.asistencia_exc_antes`, `private.detalle_sesion`, `private.es_apoyo`, `private.exportar_asistencia`, `private.familia_asistencia`, `private.familia_ausencias`, `private.importar_catalogo`, `private.materia_familia`, `private.materias_de_seccion`, `private.mis_asignaciones`, `private.respaldo_completo`, `private.revisar_ato_sesion`, `private.soporte_asignaciones_docente`, `private.soporte_crear_materia`, `private.soporte_editar_materia`, `private.soporte_fijar_materias`, `private.soporte_materias`, `private.soporte_validar`, `private.soporte_validar_principal` |
| `matriculas` | `20261213170430_esquema_inicial.sql:109` | `app/asistencia/page.tsx`, `lib/datos-docente.ts` | `private.abrir_sesion`, `private.agregar_a_sesion`, `private.apoyo_estudiantes`, `private.apoyo_secciones`, `private.buscar_estudiantes`, `private.buzon_difundir`, `private.buzon_escribir_plantilla`, `private.crear_estudiante`, `private.definir_grupo`, `private.detalle_sesion`, `private.encargados_del_colegio`, `private.familia_yo`, `private.importar_base`, `private.mis_asignaciones`, `private.mis_estudiantes`, `private.puedo_ver_estudiante`, `private.registrar_incidencia`, `private.respaldo_completo`, `private.secciones_para_elegir`, `private.soporte_secciones`, `private.trasladar_estudiante`, `public.secciones_con_conteos` |
| `niveles` | `20261213170430_esquema_inicial.sql:39` | — | `private.apoyo_boletas`, `private.apoyo_secciones`, `private.armar_bitacora_ato`, `private.encargados_del_colegio`, `private.exportar_asistencia`, `private.historial_ato_estudiante`, `private.importar_base`, `private.importar_catalogo`, `private.mis_asignaciones`, `private.respaldo_completo`, `private.secciones_del_colegio`, `private.secciones_para_elegir`, `private.soporte_asignaciones_docente`, `private.soporte_secciones`, `public.secciones_con_conteos` |
| `plan_acciones` | `20261213170430_esquema_inicial.sql:154` | — | `private.apoyo_boletas`, `private.armar_bitacora_ato`, `private.importar_base`, `private.respaldo_completo`, `public.guardar_boleta` |
| `plan_estudios` | `20261215153723_asistencia_y_ato_automatico.sql:51` | `app/soporte/page.tsx` | `private.importar_catalogo`, `private.materias_de_seccion`, `private.mis_asignaciones`, `private.respaldo_completo`, `private.soporte_materias` |
| `respaldos_descargas` | `20261214152905_bitacora_respaldo_e_historial_ato.sql:42` | `app/api/respaldo/route.ts`, `lib/datos-docente.ts` | `private.respaldo_completo` |
| `secciones` | `20261213170430_esquema_inicial.sql:68` | `app/api/admin/docentes/route.ts`, `app/api/admin/estado-supabase/route.ts` | `private.apoyo_boletas`, `private.apoyo_secciones`, `private.armar_bitacora_ato`, `private.buscar_estudiantes`, `private.buzon_escribir_plantilla`, `private.buzon_mis_difusiones`, `private.crear_estudiante`, `private.detalle_sesion`, `private.elegir_seccion`, `private.encargados_del_colegio`, `private.exportar_asistencia`, `private.familia_difusiones`, `private.familia_yo`, `private.historial_ato_estudiante`, `private.importar_base`, `private.materias_de_seccion`, `private.mis_asignaciones`, `private.mis_secciones`, `private.puedo_ver_seccion`, `private.respaldo_completo`, `private.revisar_ato_sesion`, `private.secciones_del_colegio`, `private.secciones_para_elegir`, `private.secciones_que_guio`, `private.soporte_asignaciones_docente`, `private.soporte_asignar_materia`, `private.soporte_asignar_seccion`, `private.soporte_asistencia_seccion`, `private.soporte_docentes`, `private.soporte_secciones`, `private.soporte_secciones_elegir`, `private.soporte_validar`, `private.soy_guia_de`, `private.trasladar_estudiante`, `public.secciones_con_conteos` |
| `soporte_secciones` | `20261219223755_panel_soporte.sql:26` | — | `private.respaldo_completo`, `private.soporte_secciones`, `private.soporte_secciones_elegir` |

## 6. Mensajes de error

| Mensaje | Dónde nace |
|---|---|
| Al archivo le faltan partes del machote (años, niveles, secciones, estudiantes o matrículas). | `private.importar_base → 20261213211357_importar_base_escolar.sql:58` |
| Alguna sección no es de tu colegio o no está activa. | `private.soporte_secciones_elegir → 20261219223755_panel_soporte.sql:116` |
| Bitácora no válida. | `app/api/respaldo/bitacoras/[id]/route.ts:9` |
| Boleta no válida. | `app/api/boletas/[id]/excel/route.ts:15`<br>`app/api/boletas/[id]/route.ts:8` |
| Cada estudiante debe traer … lección(es). | `private.guardar_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:686` |
| Campos desconocidos en el mensaje: …. | `private.buzon_version_guardia → 20261217203508_mensajes_predeterminados_y_difusion.sql:178` |
| Cédula en formato oficial: solo números, sin guiones ni espacios, con los ceros (9 a 12 dígitos). | `app/admin/encargados/page.tsx:67` |
| Dato no permitido en el mensaje: …. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:135` |
| Datos incorrectos. | `app/login/login-form.tsx:47` |
| Datos no válidos. | `app/api/admin/bloqueo/route.ts:12`<br>`app/api/admin/credenciales/route.ts:16`<br>`app/api/admin/permisos/route.ts:20` |
| Docente agregado, pero no se pudo crear la cuenta: … | `app/api/admin/docentes/route.ts:59` |
| El archivo contiene identificadores repetidos. | `lib/base-escolar.ts:41` |
| El archivo es de “…” y este colegio es “…”. | `private.importar_base → 20261213211357_importar_base_escolar.sql:99` |
| El archivo mezcla registros de más de un colegio. | `lib/base-escolar.ts:44` |
| El archivo no coincide con el machote 1.0.0 (…: …). | `lib/base-escolar.ts:37` |
| El archivo no contiene JSON válido. | `app/admin/base/page.tsx:27`<br>`app/admin/catalogo/page.tsx:30` |
| El archivo no es un catálogo de materias (falta "modulo": "catalogo_academico"). | `private.importar_catalogo → 20261215153723_asistencia_y_ato_automatico.sql:417` |
| El archivo no es una base escolar versión 1.0.0. | `lib/base-escolar.ts:18`<br>`private.importar_base → 20261213211357_importar_base_escolar.sql:55` |
| El archivo pesa más de … MB. | `app/admin/base/page.tsx:25` |
| El archivo pesa más de 2 MB. | `app/admin/catalogo/page.tsx:25` |
| El asunto pasa de 150 caracteres. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:150` |
| El buzón es solo de lectura: para responder, comunícate con el docente. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:423` |
| El código … es …; el alcance no cambia. | `private.buzon_plantilla_guardar → 20261217203508_mensajes_predeterminados_y_difusion.sql:420` |
| El código del colegio en el archivo (…) no coincide con el de este colegio (…). | `private.importar_base → 20261213211357_importar_base_escolar.sql:96` |
| El código lleva de 1 a 12 letras sin tildes, números o guion bajo (ej. MAT, FAE_MAT). | `private.soporte_crear_materia → 20261219223755_panel_soporte.sql:304` |
| El código, el alcance y el colegio de un mensaje predeterminado no cambian. | `private.buzon_plantilla_guardia → 20261217203508_mensajes_predeterminados_y_difusion.sql:192` |
| El dato «…» pasa de 100 caracteres. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:152` |
| El dato «…» tiene caracteres no permitidos. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:139` |
| El estudiante … tiene más de una matrícula vigente en el mismo año. | `lib/base-escolar.ts:58` |
| El estudiante ya está en esa sección. | `private.trasladar_estudiante → 20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:32` |
| El mensaje pasa de … caracteres. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:385` |
| El módulo ATO contiene boletas con identificadores repetidos. | `lib/base-escolar.ts:62` |
| El navegador no dio permiso para escribir en la carpeta. | `app/respaldo/page.tsx:103` |
| El período debe ser I o II. | `private.cambiar_periodo → 20261215153723_asistencia_y_ato_automatico.sql:609` |
| El período lo cambian el administrador o los auxiliares. | `private.cambiar_periodo → 20261215153723_asistencia_y_ato_automatico.sql:606` |
| El servidor respondió …. | `app/admin/estado-supabase.tsx:58` |
| El servidor todavía no tiene la clave secreta de Supabase. Revisa la configuración en Vercel. | `lib/admin.ts:18`<br>`lib/admin.ts:40` |
| El tipo admite máximo 30 caracteres. | `private.soporte_crear_materia → 20261219223755_panel_soporte.sql:307`<br>`private.soporte_editar_materia → 20261219223755_panel_soporte.sql:333` |
| Elige al estudiante. | `app/incidencias/page.tsx:98` |
| Elige al menos un docente. | `app/admin/page.tsx:57` |
| Elige al menos una sección. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:302` |
| Elige la falta del catálogo. | `app/incidencias/page.tsx:99` |
| Elige la sección nueva. | `app/page.tsx:192` |
| Elige un mes que ya empezó. | `private.generar_bitacora_ato → 20261214152905_bitacora_respaldo_e_historial_ato.sql:183` |
| Elige una falta del catálogo del REAC. | `private.registrar_incidencia → 20261216173040_incidencias_reac.sql:121` |
| Elige una sección de tu colegio. | `private.crear_estudiante → 20261213205301_traslados_y_nuevos_estudiantes.sql:153` |
| Elige una sección. | `private.apoyo_boletas → 20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:63` |
| Eres el docente guía de esta sección; eso solo lo cambia el administrador. | `private.elegir_seccion → 20261219225448_soporte_cierra_autoasignacion.sql:38` |
| Error desconocido. | `app/admin/estado-supabase.tsx:68` |
| Es docente de apoyo: solo ve y descarga. Quítale «Apoyo» antes de darle otro permiso. | `app/api/admin/permisos/route.ts:32` |
| Es docente de apoyo: ya ve todas las secciones y no lleva materias. | `private.soporte_validar → 20261228200505_docentes_de_apoyo.sql:174` |
| Es el docente guía de esa sección; el guía lo cambia el administrador. | `private.soporte_asignar_seccion → 20261219223755_panel_soporte.sql:230` |
| Esa incidencia ya estaba anulada. | `private.anular_incidencia → 20261216173040_incidencias_reac.sql:166` |
| Esa persona no tiene esa materia en esa sección. | `private.soporte_asignar_materia → 20261219223755_panel_soporte.sql:263` |
| Esa sección no tiene listas confirmadas en ese período. | `app/api/apoyo/excel/route.ts:22` |
| Esa sesión fue eliminada. | `private.asistencia_exc_antes → 20261215153723_asistencia_y_ato_automatico.sql:304` |
| Escribe al menos 2 letras del nombre, la cédula o el código. | `app/page.tsx:186`<br>`app/soporte/page.tsx:401` |
| Escribe al menos 3 letras o números para buscar. | `app/apoyo/page.tsx:61` |
| Escribe el asunto y el texto del mensaje. | `private.buzon_plantilla_guardar → 20261217203508_mensajes_predeterminados_y_difusion.sql:415` |
| Escribe el asunto. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:399` |
| Escribe el mensaje. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:384` |
| Escribe el motivo de la anulación (al menos 5 letras). | `private.anular_incidencia → 20261216173040_incidencias_reac.sql:169` |
| Escribe el motivo de la justificación. | `private.justificar_ausencia → 20261215153723_asistencia_y_ato_automatico.sql:871`<br>`private.justificar_en_mi_registro → 20261215153723_asistencia_y_ato_automatico.sql:905` |
| Escribe el motivo para reabrir la sesión. | `private.reabrir_sesion → 20261215153723_asistencia_y_ato_automatico.sql:846` |
| Escribe el nombre de la materia (máximo 120 caracteres). | `private.soporte_crear_materia → 20261219223755_panel_soporte.sql:306`<br>`private.soporte_editar_materia → 20261219223755_panel_soporte.sql:332` |
| Escribe el nombre y el primer apellido. | `private.crear_estudiante → 20261213205301_traslados_y_nuevos_estudiantes.sql:149` |
| Escribe la respuesta. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:424` |
| Escribe tu correo, o tu cédula solo con números. | `app/login/login-form.tsx:32` |
| Ese bloque no existe en el horario del colegio. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:138` |
| Ese docente no es de tu colegio. | `app/api/admin/bloqueo/route.ts:18`<br>`app/api/admin/permisos/route.ts:34` |
| Ese docente todavía no tiene cuenta. | `app/api/admin/bloqueo/route.ts:20` |
| Ese estudiante no es de tu colegio. | `private.registrar_incidencia → 20261216173040_incidencias_reac.sql:117` |
| Ese estudiante no está matriculado en la sección. | `private.agregar_a_sesion → 20261215153723_asistencia_y_ato_automatico.sql:940` |
| Ese estudiante no está matriculado en tu colegio. | `private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:263` |
| Ese estudiante no tiene ausencias injustificadas en esta sesión. | `private.justificar_ausencia → 20261215153723_asistencia_y_ato_automatico.sql:883`<br>`private.justificar_en_mi_registro → 20261215153723_asistencia_y_ato_automatico.sql:909` |
| Ese estudiante no tiene encargado registrado con cuenta. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:398` |
| Ese estudiante no tiene encargado registrado. | `private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:269` |
| Ese mensaje es para secciones completas: envíalo como difusión. | `private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:247` |
| Ese mensaje es para una sola familia: envíalo desde el estudiante. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:299` |
| Ese mes es demasiado antiguo. | `private.generar_bitacora_ato → 20261214152905_bitacora_respaldo_e_historial_ato.sql:186` |
| Esos docentes no son de tu colegio. | `app/api/admin/cuentas/route.ts:28` |
| Esos encargados no son de tu colegio. | `app/api/admin/encargados/cuentas/route.ts:34` |
| Esta materia ya es principal de otras materias de apoyo; no puede ser de apoyo. | `private.soporte_validar_principal → 20261219223755_panel_soporte.sql:288` |
| Esta pantalla es para docentes de apoyo, auxiliares y administración. | `private.apoyo_actual → 20261228200505_docentes_de_apoyo.sql:52` |
| Estado de asistencia desconocido: … | `private.guardar_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:691` |
| Este archivo no es un catálogo de materias (falta "modulo": "catalogo_academico"). | `app/admin/catalogo/page.tsx:28` |
| Este navegador no deja guardar en una carpeta. Usa Chrome o Edge en la computadora, o descarga los archivos. | `app/respaldo/page.tsx:93` |
| Estudiante no válido. | `app/api/students/[id]/historial-ato/route.ts:9`<br>`app/api/students/[id]/route.ts:10`<br>`private.registrar_incidencia → 20261216173040_incidencias_reac.sql:111` |
| Falta el dato «…» del mensaje. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:158` |
| Falta el nombre del encargado. | `private.guardar_encargado → 20261215163227_encargados_y_buzon.sql:197` |
| Falta SUPABASE_SECRET_KEY en el servidor (Vercel → Settings → Environment Variables). | `lib/supabase/admin.ts:11` |
| Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o _ANON_KEY). Ejecuta `vercel env pull .env.local`. | `lib/supabase/env.ts:10` |
| Formato de asistencia inválido. | `private.guardar_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:680` |
| Hay asistencia marcada en lecciones que quedarían fuera: quítala antes de bajar a … lección(es). | `private.asistencia_sesion_antes → 20261215153723_asistencia_y_ato_automatico.sql:356` |
| Hay un dato que no existe (estudiante, sección o alerta). | `lib/session.ts:55` |
| Hay una materia que no existe en el colegio. | `private.soporte_fijar_materias → 20261228195100_materias_del_docente.sql:28` |
| La boleta ATO … apunta a un estudiante inexistente. | `lib/base-escolar.ts:64` |
| La cantidad de lecciones debe estar entre 1 y 12. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:134`<br>`private.cambiar_lecciones → 20261215153723_asistencia_y_ato_automatico.sql:718` |
| La cantidad debe ser un número de 1 a 999. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:147` |
| La cédula debe ir en formato oficial: solo números, sin guiones ni espacios (9 a 12 dígitos, con los ceros). | `private.guardar_encargado → 20261215163227_encargados_y_buzon.sql:194` |
| La contraseña escrita a mano es para un solo docente. | `app/api/admin/cuentas/route.ts:22` |
| La contraseña escrita a mano es para un solo encargado. | `app/api/admin/encargados/cuentas/route.ts:25` |
| La fecha … no es válida. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:142` |
| La fecha debe venir como AAAA-MM-DD. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:141` |
| La fecha es demasiado antigua. | `private.registrar_incidencia → 20261216173040_incidencias_reac.sql:132` |
| La fecha no es válida. | `private.registrar_incidencia → 20261216173040_incidencias_reac.sql:126` |
| La fecha no puede ser futura. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:131`<br>`private.registrar_incidencia → 20261216173040_incidencias_reac.sql:129` |
| La hora debe venir como HH:MM. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:145` |
| La justificación oficial la hacen los auxiliares o el administrador. Como docente puedes justificar en tu registro propio. | `private.justificar_ausencia → 20261215153723_asistencia_y_ato_automatico.sql:868` |
| La lección … no existe: la sesión tiene … lección(es). | `private.asistencia_exc_antes → 20261215153723_asistencia_y_ato_automatico.sql:311` |
| La marca «presente, no trabajó» (P roja) solo existe en materias de apoyo como FAE. | `private.asistencia_exc_antes → 20261215153723_asistencia_y_ato_automatico.sql:316` |
| La materia principal debe ser una materia activa de tu colegio que no sea de apoyo. | `private.soporte_validar_principal → 20261219223755_panel_soporte.sql:285` |
| La matrícula … apunta a un estudiante o sección que no está en el archivo. | `private.importar_base → 20261213211357_importar_base_escolar.sql:244` |
| La matrícula … apunta a un estudiante, sección, grado o año inexistente. | `lib/base-escolar.ts:55` |
| La matrícula del estudiante … no coincide con el grado y año de su sección. | `lib/base-escolar.ts:56` |
| La respuesta pasa de … caracteres. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:425` |
| La sección … apunta a un año o nivel que no está en el archivo. | `private.importar_base → 20261213211357_importar_base_escolar.sql:178` |
| La sección … apunta a un docente guía inexistente. | `lib/base-escolar.ts:50` |
| La sección … apunta a un grado o año lectivo inexistente. | `lib/base-escolar.ts:49` |
| La sección no tiene estudiantes matriculados para pasar lista. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:162` |
| La sesión no está cerrada. | `private.reabrir_sesion → 20261215153723_asistencia_y_ato_automatico.sql:844` |
| La sesión venció. Vuelve a entrar. | `app/admin/estado-supabase.tsx:55` |
| La sesión ya está cerrada: reábrela para cambiar la asistencia. | `private.asistencia_exc_antes → 20261215153723_asistencia_y_ato_automatico.sql:307`<br>`private.guardar_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:679` |
| La sesión ya está cerrada: reábrela primero. | `private.agregar_a_sesion → 20261215153723_asistencia_y_ato_automatico.sql:938`<br>`private.cambiar_lecciones → 20261215153723_asistencia_y_ato_automatico.sql:716` |
| La sesión ya estaba cerrada. | `private.cerrar_sesion → 20261215153723_asistencia_y_ato_automatico.sql:828` |
| La tienen … asignación(es) activas: quítasela primero a esos docentes. | `private.soporte_editar_materia → 20261219223755_panel_soporte.sql:340` |
| Las dos contraseñas no coinciden. | `app/cuenta/cuenta-form.tsx:21` |
| Las incidencias todavía no están activadas en la base de datos. | `app/incidencias/page.tsx:63` |
| Las respuestas por mensaje van de 0 a 5. | `private.cambiar_ajustes_buzon → 20261215163227_encargados_y_buzon.sql:269` |
| Las versiones de un mensaje predeterminado no se cambian ni se borran: se crea una versión nueva. | `private.buzon_version_guardia → 20261217203508_mensajes_predeterminados_y_difusion.sql:170` |
| Llegaste al máximo de 10 envíos a secciones por día. Intenta mañana. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:308` |
| Llegaste al máximo de 30 mensajes por hora. Intenta más tarde. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:388`<br>`private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:253` |
| Los datos del mensaje no son válidos. | `private.buzon_normalizar → 20261217203508_mensajes_predeterminados_y_difusion.sql:132` |
| Los mensajes predeterminados no se borran: se desactivan. | `private.buzon_plantilla_guardia → 20261217203508_mensajes_predeterminados_y_difusion.sql:189` |
| Marca estudiantes que ya tengan encargado. | `app/admin/encargados/page.tsx:87` |
| Materia con código o nombre inválido: … | `private.importar_catalogo → 20261215153723_asistencia_y_ato_automatico.sql:422` |
| Ninguna familia de esas secciones tiene encargado registrado. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:327` |
| No disponible. | `app/api/students/[id]/historial-ato/route.ts:12` |
| No encontré a esa persona activa en tu colegio. | `private.soporte_validar → 20261228200505_docentes_de_apoyo.sql:172` |
| No encontré a esa persona en tu colegio. | `private.soporte_asignaciones_docente → 20261226221717_matematica_fae_un_docente.sql:216` |
| No encontré a ese docente. | `private.soporte_fijar_materias → 20261228195100_materias_del_docente.sql:31` |
| No encontré el mensaje …. | `private.buzon_plantilla_activar → 20261217203508_mensajes_predeterminados_y_difusion.sql:447` |
| No encontré esa bitácora. | `app/api/respaldo/bitacoras/[id]/route.ts:14` |
| No encontré esa boleta o no tienes permiso para editarla. | `public.guardar_boleta → 20261213175009_guardar_boleta.sql:58` |
| No encontré esa boleta. | `app/api/boletas/[id]/excel/route.ts:21`<br>`app/api/boletas/[id]/route.ts:17`<br>`app/api/boletas/[id]/route.ts:42` |
| No encontré esa conversación. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:392`<br>`private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:258`<br>`private.buzon_hilo → 20261215163227_encargados_y_buzon.sql:479`<br>`private.buzon_responder → 20261215163227_encargados_y_buzon.sql:420` |
| No encontré esa incidencia. | `private.anular_incidencia → 20261216173040_incidencias_reac.sql:160` |
| No encontré esa materia activa en tu colegio. | `private.soporte_validar → 20261228200505_docentes_de_apoyo.sql:180` |
| No encontré esa materia en tu colegio. | `private.asignar_materia → 20261219225448_soporte_cierra_autoasignacion.sql:58`<br>`private.soporte_editar_materia → 20261219223755_panel_soporte.sql:327` |
| No encontré esa materia entre las tuyas. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:124`<br>`private.definir_grupo → 20261215153723_asistencia_y_ato_automatico.sql:585` |
| No encontré esa materia. | `private.resumen_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:1049`<br>`private.sesiones_de → 20261226221717_matematica_fae_un_docente.sql:173` |
| No encontré esa sección activa en tu colegio. | `private.soporte_validar → 20261228200505_docentes_de_apoyo.sql:177` |
| No encontré esa sección en tu colegio. | `private.elegir_seccion → 20261219225448_soporte_cierra_autoasignacion.sql:31`<br>`private.soporte_asistencia_seccion → 20261226221717_matematica_fae_un_docente.sql:112`<br>`private.trasladar_estudiante → 20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:25` |
| No encontré esa sección. | `private.exportar_asistencia → 20261228200505_docentes_de_apoyo.sql:96` |
| No encontré esa sesión. | `private.detalle_sesion → 20261215153723_asistencia_y_ato_automatico.sql:954`<br>`private.justificar_ausencia → 20261215153723_asistencia_y_ato_automatico.sql:866`<br>`private.justificar_en_mi_registro → 20261215153723_asistencia_y_ato_automatico.sql:895`<br>`private.sesion_editable → 20261215153723_asistencia_y_ato_automatico.sql:663` |
| No encontré ese encargado. | `private.estado_encargado → 20261215163227_encargados_y_buzon.sql:257` |
| No encontré ese estudiante en tu colegio. | `private.guardar_encargado → 20261215163227_encargados_y_buzon.sql:202`<br>`private.historial_ato_estudiante → 20261214152905_bitacora_respaldo_e_historial_ato.sql:267`<br>`private.trasladar_estudiante → 20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:22` |
| No encontré ese estudiante en tus secciones. | `app/api/students/[id]/route.ts:21` |
| No encontré ese mensaje predeterminado. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:297`<br>`private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:245` |
| No encontré ese mensaje. | `private.familia_difusion_leer → 20261217203508_mensajes_predeterminados_y_difusion.sql:394` |
| No encontré ese registro o no tienes acceso. | `lib/session.ts:54` |
| No hay listas confirmadas en … para esas secciones.${pendientes ? | `app/components/descarga-registro.tsx:35` |
| No hay listas de asistencia en esas fechas. | `app/api/asistencia/excel/route.ts:71` |
| No puedes bloquear tu propia cuenta. | `app/api/admin/bloqueo/route.ts:15` |
| No se encontró la plantilla Excel. | `app/api/boletas/[id]/excel/route.ts:24` |
| No se pudieron cargar los datos. | `app/page.tsx:71` |
| No se pudieron cargar tus materias. Recarga la página. | `app/components/mis-secciones.tsx:31` |
| No se pudieron crear las cuentas. | `app/admin/encargados/page.tsx:93` |
| No se pudo abrir la boleta. | `app/page.tsx:167` |
| No se pudo actualizar la boleta. | `app/api/boletas/[id]/route.ts:29` |
| No se pudo armar el Excel. | `app/admin/encargados/page.tsx:100` |
| No se pudo buscar. | `app/page.tsx:187` |
| No se pudo cambiar la contraseña. | `app/cuenta/cuenta-form.tsx:31` |
| No se pudo cambiar la contraseña. Vuelve a entrar e intenta de nuevo. | `app/cuenta/cuenta-form.tsx:26` |
| No se pudo cargar el catálogo. | `app/admin/catalogo/page.tsx:37` |
| No se pudo cargar la base. | `app/admin/base/page.tsx:38` |
| No se pudo cargar la lista. | `app/admin/encargados/page.tsx:43` |
| No se pudo cargar. | `app/admin/page.tsx:22`<br>`app/respaldo/page.tsx:58` |
| No se pudo conectar con Supabase. | `app/admin/base/page.tsx:40`<br>`app/admin/catalogo/page.tsx:39` |
| No se pudo crear el estudiante. | `app/page.tsx:203` |
| No se pudo descargar. | `app/respaldo/page.tsx:44` |
| No se pudo eliminar la boleta. | `app/page.tsx:179` |
| No se pudo guardar el estudiante. | `app/page.tsx:151` |
| No se pudo guardar la boleta. | `app/api/boletas/route.ts:23`<br>`app/page.tsx:173` |
| No se pudo guardar. | `app/admin/encargados/page.tsx:71` |
| no se pudo leer la asistencia. | `app/components/descarga-registro.tsx:31` |
| No se pudo mover al estudiante. | `app/page.tsx:197` |
| No se pudo preparar el archivo. | `app/components/descarga-registro.tsx:43` |
| No se pudo preparar el Excel de esta boleta. | `app/api/boletas/[id]/excel/route.ts:111` |
| No se pudo preparar el Excel. | `app/admin/page.tsx:105`<br>`app/api/apoyo/excel/route.ts:32`<br>`app/apoyo/page.tsx:69` |
| No se pudo preparar el respaldo. | `app/api/asistencia/excel/route.ts:81`<br>`app/components/mis-secciones.tsx:43`<br>`app/components/mis-secciones.tsx:48` |
| No tienes acceso a ese estudiante. | `private.encargado_de → 20261215163227_encargados_y_buzon.sql:367`<br>`private.familia_asistencia → 20261215163227_encargados_y_buzon.sql:315`<br>`private.familia_ausencias → 20261215163227_encargados_y_buzon.sql:342`<br>`private.familia_incidencias → 20261216173040_incidencias_reac.sql:183` |
| No tienes buzón. | `private.buzon_mis_hilos → 20261215163227_encargados_y_buzon.sql:447` |
| No tienes permiso para crear estudiantes. Pídeselo al administrador. | `private.crear_estudiante → 20261213205301_traslados_y_nuevos_estudiantes.sql:146` |
| No tienes permiso para hacer eso con esta sección o estudiante. | `lib/session.ts:52` |
| No tienes permiso para la bitácora y el respaldo. Pídeselo al administrador. | `lib/respaldo.ts:10`<br>`private.generar_bitacora_ato → 20261214152905_bitacora_respaldo_e_historial_ato.sql:180`<br>`private.respaldo_completo → 20261219225448_soporte_cierra_autoasignacion.sql:85` |
| No tienes permiso para ver el historial ATO. | `private.historial_ato_estudiante → 20261214152905_bitacora_respaldo_e_historial_ato.sql:264` |
| Ocurrió un error con la base de datos. | `app/apoyo/page.tsx:24`<br>`app/asistencia/page.tsx:34`<br>`app/soporte/page.tsx:57` |
| Ocurrió un error. | `app/admin/page.tsx:17`<br>`app/admin/page.tsx:53`<br>`app/apoyo/page.tsx:30`<br>`app/asistencia/page.tsx:50`<br>`app/respaldo/page.tsx:39`<br>`app/respaldo/page.tsx:88`<br>`app/soporte/page.tsx:61` |
| Pasaron más de 72 horas desde que cerraste la sesión: pídele al administrador que la reabra. | `private.reabrir_sesion → 20261215153723_asistencia_y_ato_automatico.sql:849` |
| Primero elige tu propia contraseña en «Mi contraseña». | `lib/supabase/proxy.ts:49` |
| Primero marca esa sección como tuya en «Secciones». | `private.asignar_materia → 20261219225448_soporte_cierra_autoasignacion.sql:55`<br>`private.materias_de_seccion → 20261215153723_asistencia_y_ato_automatico.sql:491` |
| Puedes elegir hasta 20 secciones por envío. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:303` |
| Revisa el formato de los datos. | `lib/session.ts:56` |
| Revisa las fechas: la primera debe ser anterior o igual a la última. | `app/api/asistencia/excel/route.ts:59` |
| Sección no válida. | `app/api/asistencia/excel/route.ts:58` |
| Sección o período no válido. | `app/api/apoyo/excel/route.ts:15` |
| Selecciona al menos una alerta. | `app/page.tsx:170` |
| Selecciona un estudiante. | `app/page.tsx:170` |
| Solo el administrador cambia la regla del buzón. | `private.cambiar_ajustes_buzon → 20261215163227_encargados_y_buzon.sql:267` |
| Solo el administrador cambia los mensajes predeterminados. | `private.buzon_plantilla_activar → 20261217203508_mensajes_predeterminados_y_difusion.sql:443`<br>`private.buzon_plantilla_guardar → 20261217203508_mensajes_predeterminados_y_difusion.sql:413` |
| Solo el administrador carga el catálogo de materias. | `private.importar_catalogo → 20261215153723_asistencia_y_ato_automatico.sql:415` |
| Solo el administrador del colegio puede cargar la base escolar. | `private.importar_base → 20261213211357_importar_base_escolar.sql:54` |
| Solo el administrador del colegio puede comprobar la conexión. | `app/api/admin/estado-supabase/route.ts:27` |
| Solo el administrador del colegio puede hacer esto. | `lib/admin.ts:11` |
| Solo el administrador puede comprobar la conexión. | `app/admin/estado-supabase.tsx:56` |
| Solo el administrador y los auxiliares administran encargados. | `private.encargados_del_colegio → 20261215163227_encargados_y_buzon.sql:163`<br>`private.estado_encargado → 20261215163227_encargados_y_buzon.sql:253`<br>`private.guardar_encargado → 20261215163227_encargados_y_buzon.sql:190`<br>`private.quitar_encargado → 20261215163227_encargados_y_buzon.sql:237` |
| Solo el administrador y los auxiliares administran las cuentas de las familias. | `lib/admin.ts:33` |
| Solo el administrador y los auxiliares ven la asistencia de todo el colegio. | `private.mis_asignaciones → 20261226221717_matematica_fae_un_docente.sql:57` |
| Solo el administrador, los auxiliares y el personal administrativo usan el panel de soporte. | `private.soporte_actual → 20261219223755_panel_soporte.sql:54` |
| Solo el administrador, los auxiliares y los docentes de apoyo descargan la asistencia de todas las materias. | `private.exportar_asistencia → 20261228200505_docentes_de_apoyo.sql:93` |
| Solo el docente que pasó lista (o el administrador) puede cambiar esta sesión. | `private.sesion_editable → 20261215153723_asistencia_y_ato_automatico.sql:665` |
| Solo los auxiliares y la administración tienen permiso para mover estudiantes de sección. | `private.trasladar_estudiante → 20261228201132_traslados_solo_auxiliares_y_boletas_de_apoyo.sql:18` |
| Solo puedes enviar a tus secciones. | `private.buzon_difundir → 20261217203508_mensajes_predeterminados_y_difusion.sql:305` |
| Solo puedes escribir a encargados de estudiantes de tus secciones. | `private.buzon_escribir → 20261215163227_encargados_y_buzon.sql:395`<br>`private.buzon_escribir_plantilla → 20261217203508_mensajes_predeterminados_y_difusion.sql:266` |
| Solo puedes justificar en tu registro tus propias sesiones. | `private.justificar_en_mi_registro → 20261215153723_asistencia_y_ato_automatico.sql:897` |
| Solo puedes registrar incidencias de estudiantes de tus secciones. | `private.registrar_incidencia → 20261216173040_incidencias_reac.sql:114` |
| Solo quien la registró o el administrador puede anularla. | `private.anular_incidencia → 20261216173040_incidencias_reac.sql:163` |
| Solo se elimina una sesión que nunca se cerró. | `private.eliminar_sesion → 20261215153723_asistencia_y_ato_automatico.sql:924` |
| Tiene … materia(s) en esa sección: quítaselas primero. | `private.soporte_asignar_seccion → 20261219223755_panel_soporte.sql:234` |
| Todavía no hay listas de asistencia para respaldar. | `app/api/asistencia/excel/route.ts:67` |
| Todavía no hay mensajes del docente. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:428` |
| Tu cédula no está registrada como encargado o la cuenta está desactivada. Habla con el colegio. | `private.familia_yo → 20261215163227_encargados_y_buzon.sql:287` |
| Tu correo no está registrado como docente activo. | `private.docente_actual → 20261213205301_traslados_y_nuevos_estudiantes.sql:43`<br>`private.historial_ato_estudiante → 20261214152905_bitacora_respaldo_e_historial_ato.sql:261`<br>`public.guardar_boleta → 20261213175009_guardar_boleta.sql:30` |
| Tu correo no está registrado como docente de un colegio. Pide al administrador que te agregue. | `lib/session.ts:38` |
| Tu cuenta de docente de apoyo no tiene permiso para hacer cambios. | `private.apoyo_no_escribe → 20261228200505_docentes_de_apoyo.sql:25` |
| Tu cuenta de encargado no está activa. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:418`<br>`private.familia_difusion_leer → 20261217203508_mensajes_predeterminados_y_difusion.sql:389`<br>`private.familia_difusiones → 20261217203508_mensajes_predeterminados_y_difusion.sql:370` |
| Tu cuenta está bloqueada. Habla con el administrador del colegio. | `app/login/login-form.tsx:50` |
| Tu sesión terminó. | `app/admin/page.tsx:16`<br>`app/respaldo/page.tsx:38` |
| Tu sesión terminó. Vuelve a entrar. | `lib/session.ts:26`<br>`lib/supabase/proxy.ts:36` |
| Tus materias las asigna soporte (administración, auxiliares o personal administrativo). Pídeles la que falte. | `private.asignar_materia → 20261219225448_soporte_cierra_autoasignacion.sql:52` |
| Tus secciones las asigna soporte (administración, auxiliares o personal administrativo). Pídeles la que falte. | `private.elegir_seccion → 20261219225448_soporte_cierra_autoasignacion.sql:28` |
| Un estudiante no está en la lista de esta sesión. | `private.guardar_asistencia → 20261215153723_asistencia_y_ato_automatico.sql:684` |
| Una materia no puede ser de apoyo de sí misma. | `private.soporte_validar_principal → 20261219223755_panel_soporte.sql:282` |
| Usa al menos 8 caracteres. | `app/cuenta/cuenta-form.tsx:20` |
| Ya existe un estudiante con esa cédula. Búscalo y trasládalo en lugar de crearlo. | `private.crear_estudiante → 20261213205301_traslados_y_nuevos_estudiantes.sql:156` |
| Ya existe una materia con el código …. | `private.soporte_crear_materia → 20261219223755_panel_soporte.sql:309` |
| Ya hay un docente con ese correo en el colegio. | `app/api/admin/docentes/route.ts:53` |
| Ya respondiste a este mensaje. Para seguir, comunícate con el docente. | `private.buzon_responder → 20261215163227_encargados_y_buzon.sql:432` |
| Ya tienes una sesión de esa materia ese día y en ese bloque. | `private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:144`<br>`private.abrir_sesion → 20261226221717_matematica_fae_un_docente.sql:151` |

## 7. Etiquetas por archivo

- **`app/soporte/page.tsx`:** Tipos y pestañas · Llamadas a la base y utilidades · Marco del panel y pestañas · Asignaciones: docente → secciones y materias · Materias · Secciones que sigo (filtro de trabajo) · Listas de asistencia por sección · Mover estudiantes (solo auxiliares y administración) · Familias: la pantalla de encargados que ya existe
- **`app/asistencia/page.tsx`:** Tipos y carga de datos · Estados de asistencia · Pantalla de asistencia: estado y carga · Elegir sección, materia y sesión · Marcar, guardar y reabrir · Ver y corregir una sesión · Pasar lista · Resumen REAC
- **`app/page.tsx`:** Tipos y valores iniciales · Carga de datos · Pantalla principal: estado y atajos · Estudiantes: abrir y guardar · Boletas: crear, editar y eliminar · Traslados y estudiantes nuevos · Vista Mover estudiantes · Vista Mis secciones · Vista Estudiantes · Vista Boletas · Inicio con tarjetas y resumen · Piezas pequeñas y tabla de boletas
- **`app/incidencias/page.tsx`:** Tipos y utilidades · Pantalla de incidencias: estado y carga · Registrar y anular · Filtros y lista
