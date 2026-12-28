# Base de datos (Supabase)

Proyecto Supabase `boletas-ato` (ref `dqmjiqrggztdhqdasdwn`, us-east-1, Postgres 17).

Los archivos de `migrations/` son la fuente de verdad. Cada uno se aplica una sola vez, en orden, con el conector de Supabase (`apply_migration`) o con `supabase db push`. El nombre del archivo lleva la **versión que registró Supabase** al aplicarlo, para que coincida con `supabase_migrations.schema_migrations`.

| Versión | Archivo | Qué hace |
| --- | --- | --- |
| 20261213170430 | `esquema_inicial.sql` | 13 tablas, funciones de acceso, RLS, grants y los 74 indicadores ATO. |
| 20261213170616 | `ajustes_permisos_y_politicas.sql` | Quita privilegios sobrantes (`TRUNCATE`, `REFERENCES`, `TRIGGER`), separa las políticas de administrador por acción y cierra `public.rls_auto_enable()` a la API. |
| 20261213175009 | `guardar_boleta.sql` | Columna `estudiantes.observaciones` y la función `public.guardar_boleta(p_id, p)`, que crea o actualiza una boleta con sus alertas, acciones y contactos en una sola transacción. `security invoker`: RLS decide qué puede guardar el docente. Solo la ejecuta `authenticated`. |
| 20261213205301 | `traslados_y_nuevos_estudiantes.sql` | Traslados y alta de estudiantes. Columna `docentes.puede_crear_estudiantes` (la casilla "Crea estudiantes" del panel), columnas `matriculas.registrado_por` y `motivo`, índice único de una matrícula vigente por estudiante y año. Funciones `secciones_del_colegio()`, `buscar_estudiantes(texto)`, `trasladar_estudiante(estudiante, sección, motivo)` y `crear_estudiante(p)`: públicas `security invoker` que llaman a su gemela en `private` (`security definer`). Solo `authenticated`. |
| 20261213211357 | `importar_base_escolar.sql` | Carga de la base escolar JSON 1.0.0 del Registro: columna `instituciones.codigo_mep`, funciones `private.norm`, `private.fecha` y `importar_base(p, p_aplicar)` (simulacro con `p_aplicar = false`). Solo el administrador. |
| 20261213215217 | `docentes_eligen_secciones.sql` | Cada docente marca sus secciones en la pestaña "Secciones": `secciones_para_elegir()` (todas las del colegio con nivel, guía y cantidad de estudiantes) y `elegir_seccion(sección, true/false)`, que crea o borra su fila en `docente_seccion` con rol `docente`. La sección de la que es guía no se puede quitar desde ahí. |
| 20261214152905 | `bitacora_respaldo_e_historial_ato.sql` | Bitácora mensual de boletas (`bitacoras_ato`, `generar_bitacora_ato`, tarea `pg_cron` del día 1 a las 00:05 CR), respaldo completo del colegio (`respaldo_completo()` + registro `respaldos_descargas`) e historial ATO por estudiante (`historial_ato_estudiante`). Permisos nuevos en `docentes`: `puede_ver_historial_ato` y `puede_respaldar`. |
| 20261214171430 | `respaldos_origen.sql` | `respaldos_descargas.origen` (`web` = JSON desde la app, `github` = respaldo semanal cifrado del repo privado `boletas-respaldos`, anotado por su flujo de GitHub Actions). Los dos cuentan para el aviso de último respaldo. |

## Tablas

Siguen la base escolar JSON 1.0.0 del Registro Académico MEP. Todas usan `id uuid` y guardan el ID del Registro en `id_externo`.

| Tabla | Viene de (JSON 1.0.0) | Notas |
| --- | --- | --- |
| `instituciones` | `institution` | `COL-…` |
| `anios_lectivos` | `academicYears` | `AY-2026` |
| `niveles` | `grades` | `GRD-07` |
| `docentes` | `teachers` | `auth_user_id` se llena solo cuando el docente entra por primera vez con su correo. `es_admin` = administrador del colegio en esta app. |
| `secciones` | `sections` | `docente_guia_id` viene de `guideTeacherId`. |
| `docente_seccion` | — | Asignaciones extra (además del profesor guía). |
| `estudiantes` | `students` | Incluye teléfono, correo, dirección y datos del encargado. |
| `matriculas` | `enrollments` | `vigente` = `isCurrent`. |
| `ato_indicadores` | `lib/ato-alertas.ts` | Catálogo de los 74 indicadores, por dimensión. |
| `boletas` | `modules.ato.boletas` | Estados: Activada, En proceso, En espera, Cerrada, Eliminada. |
| `boleta_alertas` | `alertas` | Códigos 1–74. |
| `plan_acciones` | `acciones` | |
| `contactos_familia` | `contactos` | |

## Función `guardar_boleta`

La app no escribe en `boletas` y sus tablas hijas por separado: llama a `rpc('guardar_boleta', { p_id, p })`.

- `p_id = null` crea; con un id, actualiza y **reemplaza** alertas, acciones y contactos.
- `p` (jsonb): `estudiante_id`, `seccion_id`, `fecha_registro`, `estado`, `observaciones`, `fecha_activacion`, `fecha_cierre`, `alertas` (lista de códigos), `acciones` (`accion`, `fecha_inicio`, `fecha_final`, `responsable`, `observaciones`, `institucion_referida`) y `contactos` (`fecha`, `via_contacto`, `persona_contactada`, `comentarios`). Las fechas vacías pasan a `null`.
- Si algo falla (por ejemplo una alerta que no existe), no queda nada a medias.
- Errores: `42501` sin docente o sin permiso, `P0002` boleta ajena o inexistente.
- "Eliminar" en la app no borra: cambia el estado a `Eliminada`.

Probado en PGlite: crea y edita en la sección propia; no edita boletas de otro docente; no crea en otra sección ni para un estudiante de otra sección; un error revierte todo; `anon` no puede ejecutarla.

## Traslados y estudiantes nuevos

- **Mover de sección** (`rpc('trasladar_estudiante', { p_estudiante, p_seccion, p_motivo })`): solo auxiliares y administración (desde `20261228201132`). Cierra la matrícula vigente (`vigente = false`, `fecha_fin`, `estado = 'trasladado'`), abre otra en la sección nueva con `registrado_por` y `motivo`, y pasa a la sección nueva las boletas **abiertas** (Activada, En proceso, En espera). Las Cerradas y Eliminadas se quedan como historial. Bloquea la matrícula (`for update`) para que dos docentes no lo muevan a la vez.
- **Buscar** (`rpc('buscar_estudiantes', { p_texto })`): todo el colegio, mínimo 2 letras, máximo 30 resultados, y **solo** nombre, cédula, código y sección. La ficha (contactos) y las boletas siguen protegidas por RLS: las ve solo el docente de la sección.
- **Destinos** (`rpc('secciones_del_colegio')`): todas las secciones activas del colegio.
- **Crear** (`rpc('crear_estudiante', { p })`): el administrador o un docente con `puede_crear_estudiantes`. Exige nombre, primer apellido y sección; rechaza una cédula que ya exista en el colegio.
- Un docente no puede darse el permiso a sí mismo: `docentes` solo lo edita el administrador (RLS).

## Carga de la base escolar (`importar_base`)

Pantalla **Administración → Cargar base escolar** (`/admin/base`). El navegador lee el JSON, lo revisa con el mismo machote que el Registro (`lib/base-escolar.ts`) y llama directo a Supabase: `rpc('importar_base', { p, p_aplicar })`. El archivo no pasa por Vercel ni por GitHub.

- `p_aplicar = false` (simulacro): hace toda la carga dentro de un bloque, arma el resumen y lo deshace.
- Colegio: por código MEP (el relleno `0000` no cuenta) o por nombre; si no coincide, se rechaza.
- **Primera carga real sobre el colegio de prueba** (`COL-PRUEBA-001` y un archivo que no es `datos-de-prueba`): borra secciones, estudiantes, matrículas y boletas ficticias, y el colegio toma nombre, código e id del archivo. Docentes y cuentas se quedan.
- Docentes: por correo, luego por nombre completo (si hay uno solo), luego por código. Un guía que no coincide se crea **sin cuenta** (sin correo en el archivo → `sin-correo+…@pendiente.invalid`).
- Secciones: por código del Registro, luego por nombre en el mismo año. El guía del archivo reemplaza al anterior.
- Estudiantes: por código, luego por cédula, y sin cédula por apellidos + nombre sin tildes. Si ya existe solo se completan los datos vacíos.
- Matrículas vigentes: si la web ya tiene al estudiante en otra sección ese año, **gana la web** y se lista en el resumen.
- Boletas ATO: una sola vez por id; van a la sección vigente del estudiante.
- Todo en una transacción: si algo falla, no queda nada a medias. Probado con 2400 estudiantes: menos de 3 s.

## Bitácora mensual, respaldo e historial ATO

- **`bitacoras_ato`**: una fila por cada bitácora generada (nunca se pisa ni se borra). `contenido` es el JSON del mes con todas las boletas **creadas** en la web ese mes (hora de Costa Rica): estudiante, nivel, sección, docente, fechas, estado, alertas con descripción, cantidad de acciones y contactos, y un resumen (por estado, nivel, sección y 10 alertas más frecuentes). `sha256` es la huella de `contenido::text`, que es exactamente lo que se descarga.
- **Automática:** `pg_cron`, tarea `bitacora-ato-mensual`, `5 6 1 * *` (06:05 UTC = 00:05 CR del día 1) → `private.generar_bitacoras_automaticas()`, una por colegio con el mes anterior; no se repite.
- **Manual:** `generar_bitacora_ato(p_mes date)`; meses futuros se rechazan.
- **Respaldo completo:** `respaldo_completo()` devuelve el texto de un JSON con todas las tablas del colegio (`to_jsonb` de cada fila; `docentes` sin `auth_user_id`) y anota la descarga en `respaldos_descargas` (quién, cuándo, bytes, SHA-256). Sirve para reconstruir la base: el plan gratis de Supabase no da respaldos descargables.
- **Quién:** bitácoras, respaldo y registro de descargas → admin y docentes con `puede_respaldar` (`private.puedo_respaldar`). Solo lectura por la API: nadie inserta, edita ni borra.
- **Historial ATO:** `historial_ato_estudiante(p_estudiante)` → boletas del estudiante (sin las Eliminadas) con fecha, estado, sección, año y cantidad de alertas. Solo admin y docentes con `puede_ver_historial_ato`; el docente sigue sin poder leer esas boletas por la tabla.
- Los permisos los marca el admin en `/admin` (casillas "Historial ATO" y "Respaldo"); un docente no puede cambiar su propia fila.

## Quién ve qué (RLS)

Las funciones de acceso están en el esquema `private`, que la API no expone: `mi_docente_id`, `mi_institucion_id`, `soy_admin_de`, `puedo_ver_seccion`, `puedo_ver_estudiante` y `puedo_ver_boleta`.

| Quién | Puede |
| --- | --- |
| Visitante sin sesión (`anon`) | Solo leer `ato_indicadores`. |
| Usuario con sesión cuyo correo no está en `docentes` | Solo leer `ato_indicadores`. |
| Docente | Ver sus secciones (guía o asignadas), los estudiantes con matrícula vigente en ellas y sus boletas. Crear y editar boletas solo de estudiantes matriculados en esas secciones, junto con sus alertas, acciones y contactos. Corregir datos de contacto de sus estudiantes. |
| Administrador del colegio (`es_admin`) | Todo lo de su colegio: crear y editar años, niveles, secciones, docentes, estudiantes y matrículas; borrar boletas de verdad (lo normal es el estado "Eliminada"). |

Comprobado el 2026-12-13 en una base de prueba (PGlite) con dos docentes y un administrador: el docente A no ve ni edita la boleta del docente B, no puede crear boletas en otra sección ni moverlas a otra sección, y no puede crear niveles. El asesor de seguridad de Supabase quedó sin avisos.

## Datos de prueba

`seed.sql` tiene la base **ficticia** `COL-PRUEBA-001` (machote 1.0.0 del Registro: identificaciones con prefijo `0-`, correos `@colegio-prueba.test`). Se genera con:

```bash
node scripts/base-escolar-a-seed.mjs "<ruta>/base-escolar-prueba-5niveles-con-ato.json" supabase/seed.sql --admin DOC-0025
```

- El script se niega a generar nada si `metadata.source` no es `datos-de-prueba` o si algún correo de docente no termina en `.test`: **nunca** se usa con una base real.
- Resuelve los `id_externo` a `uuid` con `join`s y se puede ejecutar varias veces sin duplicar (`on conflict do nothing` y `not exists` para acciones y contactos).
- Las fechas vacías pasan a `null`.
- `--admin` marca a un docente con `es_admin` (la base de prueba no trae ninguno). Por defecto, el último.

**Cargado en `boletas-ato` el 2026-12-13:**

| Tabla | Filas |
| --- | --- |
| instituciones | 1 |
| anios_lectivos | 1 |
| niveles | 5 |
| docentes | 25 (admin: `DOC-0025`, docente25@colegio-prueba.test) |
| secciones / docente_seccion | 25 / 25 (cada sección con su profesor guía) |
| estudiantes / matriculas | 250 / 250 (10 por sección) |
| boletas | 15 |
| boleta_alertas / plan_acciones / contactos_familia | 39 / 26 / 15 |

Comprobado con `scripts/huella-datos.sql`: las 12 huellas md5 de Supabase coinciden con las de una base local cargada con `seed.sql`. Con RLS, el guía de 7-4 (docente04) ve 1 sección, 10 estudiantes y 1 boleta; el guía de 7-1 (docente01) ve su sección y ninguna boleta; el admin ve todo.

**Para volver a cargarlo:** correr `seed.sql` (conector `execute_sql`, editor SQL del panel o `supabase db reset` en local). No borra nada: solo agrega lo que falte.

## Restaurar un respaldo completo

El plan gratis de Supabase no da respaldos descargables. El respaldo propio es el JSON que se baja en **Bitácora y respaldo** (`respaldo-boletas-ATO-AAAAMMDDHHMM.json`).

1. Crear un proyecto de Supabase nuevo (o usar uno vacío) y aplicar **todas** las migraciones de `supabase/migrations`, en orden.
2. En la computadora, fuera del repo: `node scripts/restaurar-respaldo.mjs <respaldo.json> [salida.sql]`. Muestra el SHA-256 del archivo (compararlo con el de la tabla «Últimos respaldos completos») y los conteos. Se niega a escribir dentro de un repositorio.
3. Ejecutar el `.sql` en el editor SQL del proyecto de destino (o con `psql`). Corre en una sola transacción: si el colegio ya existe o falta un dato, falla y no deja nada a medias. Al final comprueba los conteos de cada tabla.
4. Crear en Auth el usuario del administrador con su mismo correo: el disparador lo vincula. Desde `/admin`, volver a crear las cuentas de los docentes. Poner las variables del proyecto nuevo en Vercel.

Conserva los mismos `id`, así que las relaciones, bitácoras y permisos quedan iguales. No restaura `respaldos_descargas` ni los usuarios de Auth (las contraseñas no se respaldan).

**Probado** con `scripts/probar-restauracion.mjs` (PGlite, datos ficticios): las tablas (27 desde la migración de asistencia) quedan idénticas a la original (huella md5 de todas las columnas), el admin restaurado entra y ve todo, una segunda restauración y un respaldo dañado se rechazan sin dejar nada a medias, y restaura también en un esquema con columnas nuevas.

## Registro de asistencia y ATO automático (migración `20261215153723_asistencia_y_ato_automatico.sql`)

Aplicada el 2026-12-15 con el sí del usuario. Detalle de decisiones en `boletas de alertas tempranas\registro-web\BITACORA-REGISTRO-WEB.md` (fuera del repo).

| Tabla | Qué guarda |
| --- | --- |
| `materias` | Catálogo por colegio (`codigo` único). `materia_principal_id`: materia de apoyo (FAE → Matemática). |
| `plan_estudios` | Nivel × materia × lecciones por semana; `grupo` (p. ej. `AI+VC`). |
| `bloques_horario` | Bloques 1–12 con hora de inicio y fin. |
| `asignaciones` / `asignacion_estudiantes` | Docente × sección × materia; grupo dividido. |
| `asistencia_sesiones` | Fecha, bloque, lecciones, período (I/II), estado `abierta/cerrada/reabierta`, borrado lógico. Única por (asignación, fecha, bloque) `NULLS NOT DISTINCT`. |
| `asistencia_lista` | Lista congelada al abrir. |
| `asistencia_excepciones` | Una fila por estudiante y lección distinta de P: `T`, `AI`, `J`, `E`, `PN` (P roja, solo materias de apoyo). |
| `asistencia_justif_docente` | Justificación del docente en **su registro propio**: no cambia la base oficial ni el ATO. |
| `asistencia_historial` | Inmutable, por disparadores. |
| `asistencia_avisos` / `asistencia_ato_disparos` | Avisos de boleta ATO automática y qué sesión la disparó. |
| `asistencia_ajustes` | Período del colegio (lo cambian admin y auxiliares). |
| `docentes.es_auxiliar` | Auxiliar de asistencia (casilla en `/admin`). |

**Reglas:** códigos REAC 2026; solo AI y E cuentan como ausentismo; nota 4 si llega a 11,11 % (igual que el Registro). Al cerrar una sesión, 3 sesiones confirmadas seguidas ausente (misma sección y materia; Matemática + FAE es una sola racha) crean la boleta `Activada` con el indicador 7 o lo agregan a la abierta, y avisan al guía, al docente de la materia principal y a quien cerró. Justificación **oficial** (AI → J en la base): solo auxiliares y admin. Justificación del **docente**: en su registro (`justificar_en_mi_registro`). Reabrir: el docente ≤ 72 h, el admin siempre.

**Funciones públicas** (envoltorios `security invoker` de lógica en `private`, solo `authenticated`): `importar_catalogo`, `materias_de_seccion`, `asignar_materia`, `mis_asignaciones(p_todas)`, `definir_grupo`, `cambiar_periodo`, `abrir_sesion`, `guardar_asistencia`, `cambiar_lecciones`, `cerrar_sesion`, `reabrir_sesion`, `justificar_ausencia`, `justificar_en_mi_registro`, `eliminar_sesion`, `agregar_a_sesion`, `detalle_sesion`, `sesiones_de`, `resumen_asistencia(p_asignacion, p_periodo)`, `mis_avisos`, `marcar_avisos_leidos`. Las tablas solo tienen `select` con RLS; escribir directo da *permission denied*.

**Probado** en PGlite: `scripts/probar-asistencia.mjs` (93 casos) y `scripts/probar-restauracion.mjs` (38 casos, ahora 27 tablas idénticas). Huella de Supabase tras aplicar = huella de PGlite (funciones, columnas y políticas). Asesor de seguridad: solo el aviso previo de *Leaked Password Protection*.

## Encargados (padres de familia) y buzón (migración `20261215163227_encargados_y_buzon.sql`)

- **Tablas:** `encargados` (cédula oficial `^[0-9]{9,12}$`, sin guiones ni espacios, con ceros; cuenta de Auth con el correo interno `<cédula>@familia.boletas-ato.invalid`, que se vincula sola al crear el usuario; `correo_avisos` opcional), `encargado_estudiante` (un encargado vigente por estudiante; al cambiarlo, el vínculo viejo se cierra con `hasta`), `buzon_ajustes` (`respuestas_por_mensaje`, 1 por defecto, 0 = solo lectura; lo cambia el admin), `buzon_hilos`, `buzon_mensajes` (no se editan).
- **Administran encargados:** el admin y los auxiliares (`encargados_del_colegio`, `guardar_encargado`, `quitar_encargado`, `estado_encargado`).
- **Portal de la familia (solo lectura):** `familia_yo`, `familia_asistencia`, `familia_ausencias`. Solo sesiones confirmadas y lo oficial: sin P roja, sin la justificación del registro propio del docente, sin boletas ATO. Matemática incluye FAE.
- **Buzón:** `buzon_escribir` (el docente, solo a familias de estudiantes que ve; máx. 30 por hora), `buzon_responder` (la familia, N respuestas por cada mensaje del docente; no inicia), `buzon_mis_hilos`, `buzon_hilo` (marca leídos), `buzon_no_leidos`. RLS: los mensajes los ven solo el docente autor y la familia; ni guía, ni admin, ni auxiliares.
- **Respaldo y restauración:** las 5 tablas van en `respaldo_completo()` (encargados sin `auth_user_id`) y en el orden de `scripts/restaurar-respaldo.mjs`.
- **Pruebas:** `scripts/probar-encargados.mjs` (89 casos), además de `probar-asistencia.mjs` (93) y `probar-restauracion.mjs` (43).

## Incidencias con el catálogo del REAC 2026 (migración `20261216173040_incidencias_reac.sql`)

- **Origen:** el módulo de incidencias del Registro Académico MEP (`lib/faltas-mep.ts`, artículos 143 y 152–157). Se copió el catálogo; el Registro no se tocó.
- **`faltas_reac`:** catálogo global de 36 faltas (5 categorías: Muy Leve 5, Leve 10, Grave 20, Muy Grave 30, Gravísima 50 puntos de rebajo), con ejemplos, acción correctiva y artículo. Solo lectura para usuarios con sesión (como `ato_indicadores`).
- **`incidencias`:** una fila por falta registrada (estudiante, sección al momento, docente, fecha, falta, categoría, rebajo, detalle). No se borran: `anular_incidencia(id, motivo)` las marca `anulada` (quien la registró o el administrador).
- **`registrar_incidencia(p)`:** la base toma la categoría y el rebajo del catálogo (no del navegador), revisa que el estudiante sea de las secciones del docente, rechaza fechas futuras y devuelve `sugerir_boleta` (Grave o más) y la boleta abierta del estudiante, si hay. La app ofrece abrir o completar la boleta con la alerta 13; el docente decide.
- **Quién ve:** docentes de la sección del estudiante y el administrador (`puedo_ver_estudiante`), y la familia con `familia_incidencias(estudiante)`: solo las vigentes y sin el nombre del docente.
- **Respaldo:** `respaldo_completo()` incluye `incidencias` y `faltas_reac`; `restaurar-respaldo.mjs` restaura `incidencias`.
- **Pruebas:** `scripts/probar-incidencias.mjs` (30 casos); siguen pasando `probar-encargados.mjs` (89), `probar-asistencia.mjs` (93) y `probar-restauracion.mjs` (43).

## Para agregar un cambio

1. Crear `migrations/<AAAAMMDDHHMMSS>_<nombre>.sql`.
2. Aplicarlo (`apply_migration` o `supabase db push`).
3. Si Supabase registró otra versión, renombrar el archivo con esa versión.
4. Revisar los asesores de seguridad y rendimiento.

## Permisos de lectura por conjunto (migración `20261217165036_rls_por_conjunto.sql`)

Encontrado con las pruebas de carga del 17/12/2026: las políticas de lectura llamaban a `private.puedo_ver_seccion(fila.seccion_id)` fila por fila, y con ~470 personas a la vez el plan gratis colapsaba.

- `private.mis_secciones()`: secciones que ve el usuario actual (admin = todas las de su colegio; docente = guía o asignado). Se calcula una vez por consulta.
- `private.colegios_que_administro()`: colegios donde el usuario es admin activo.
- Políticas de lectura de `secciones`, `matriculas`, `boletas`, `estudiantes` y la política `alertas por boleta` usan `in (select …)`. Las de crear/actualizar y las funciones `puedo_ver_*` no cambian.
- Resultado: lista de boletas de un docente 107 → 3 ms, del admin 556 → 8 ms; matrículas y conteos 10–25 veces más rápidos.
- Mismo alcance comprobado con huellas md5 de lo que ve cada docente en las 5 tablas: 0 diferencias (25 docentes de prueba y 81 docentes reales, dentro de transacciones deshechas).
- Pendiente: el mismo patrón en `incidencias`, `plan_acciones`, `contactos_familia` y `docente_seccion`.

## Fase 2 del plan de rendimiento (17/12/2026)

- `20261217182812_indices_llaves_foraneas.sql`: 20 índices para las llaves foráneas que el asesor marcaba sin índice (auditoría e `institucion_id`). Las columnas de pantallas y permisos ya tenían índice.
- `20261217182823_secciones_con_conteos.sql`: `public.secciones_con_conteos()` (`security invoker`): secciones visibles con estudiantes vigentes y boletas ya contados. La usa `/api/sections` (antes bajaba todas las filas para contarlas).
- `20261217182838_rls_por_conjunto_resto.sql`: `private.colegios_que_supervisan()`, `secciones_que_guio()`, `mis_estudiantes()`, `mis_boletas()`, `mis_sesiones()`, `mis_asignaciones_visibles()`; políticas de lectura de `incidencias`, `plan_acciones`, `contactos_familia`, `boleta_alertas`, `docente_seccion`, `asistencia_sesiones`, `asistencia_lista`, `asistencia_excepciones`, `asistencia_historial`, `asistencia_ato_disparos`, `asignaciones` y `asignacion_estudiantes` con `in (select …)`.
- Alcance comprobado con huellas (transacciones deshechas, con datos ficticios de asistencia creados y deshechos dentro): 25 docentes + 10 familias de prueba (420 comparaciones) y 81 docentes reales (1 053 comparaciones): 0 diferencias.
- **Regla:** en políticas de lectura no llamar funciones con columnas de la fila; usar estas funciones de conjunto.

## Mensajes predeterminados y difusión a secciones (migración `20261217203508_mensajes_predeterminados_y_difusion.sql`)

Atajos para los mensajes más frecuentes a las familias. El mensaje libre (`buzon_escribir`) no cambia.

- **Tablas:** `buzon_plantillas` (código `AAA-00`, categoría, alcance `individual`/`grupal`, `cualquier_docente`, `activa`; `institucion_id` nulo = catálogo general) y `buzon_plantilla_versiones` (asunto y texto con campos `{estudiante}`, `{seccion}`, `{docente}`, `{fecha}`, `{hora}`, `{lugar}`, `{materia}`, `{cantidad}`, `{detalle}`). Las versiones **no se cambian ni se borran** (disparador); corregir = versión nueva. El catálogo general (14 mensajes) tiene ids fijos `5a000000-…` / `5a000001-…`, iguales en todos los proyectos.
- **Individuales** (ausencias, tardías, conducta, citas): `buzon_escribir_plantilla(estudiante, código, datos, hilo?)` crea el mensaje en `buzon_hilos`/`buzon_mensajes` como siempre, con el texto ya armado más `plantilla_version_id` y `variables`. Conducta (`INC-*`): cualquier docente del colegio; el resto, solo estudiantes de sus secciones.
- **Grupales** (reuniones, trabajos y tareas, documentos): `buzon_difundir(secciones[], código, datos)` guarda una fila en `buzon_difusiones`, las secciones en `buzon_difusion_secciones` y una fila corta por estudiante con encargado en `buzon_difusion_destinos`. El texto se arma al leer. Límite: 10 envíos por día por docente, hasta 20 secciones, solo secciones propias.
- **Familia:** `familia_difusiones()`, `familia_difusion_leer(destino, recibido?)`, `familia_difusiones_no_leidas()`. **Docente:** `buzon_plantillas_disponibles()`, `buzon_mis_difusiones()` (leídos y «Recibido»). **Admin:** `buzon_plantilla_guardar(...)` (versión propia del colegio) y `buzon_plantilla_activar(código, sí/no)`.
- **Validación en la base:** fecha `AAAA-MM-DD` → `DD/MM/AAAA`, hora `HH:MM`, cantidad 1–999, largos, sin `{}<>`; estudiante, sección y docente los pone la base.
- **RLS:** lectura por conjunto; cada difusión la ve solo el docente que la envió y cada familia solo sus filas (igual que el buzón). Escritura solo por funciones.
- **Respaldo:** `respaldo_completo()` incluye las 5 tablas (solo lo propio del colegio); `scripts/restaurar-respaldo.mjs` las restaura en orden.
- **Pruebas:** `scripts/probar-mensajes.mjs` (84 casos, con restauración en base vacía); siguen pasando `probar-incidencias.mjs` (30), `probar-encargados.mjs` (89), `probar-asistencia.mjs` (93) y `probar-restauracion.mjs` (43). Huella de Supabase tras aplicar = huella de PGlite (38 funciones, catálogo, políticas, 33 índices). Asesor de seguridad: solo el aviso previo de *Leaked Password Protection* (plan Pro).

## Panel de soporte, fase 1 (migración `20261219223755_panel_soporte.sql`)

Decisión del usuario (19/12/2026): las secciones y materias de cada docente las asignan el administrador, los auxiliares y el personal administrativo desde el panel de soporte (`/soporte`). Esta migración **solo agrega**; no cambia funciones ni políticas existentes (`elegir_seccion` y `asignar_materia` se cierran a los docentes en una fase posterior).

- **Columnas:** `docentes.tipo_personal` (`docente` | `administrativo`, por defecto `docente`), `asignaciones.asignado_por`, `docente_seccion.asignado_por`, `materias.creado_por` (opcionales, auditoría), con índices.
- **`soporte_secciones`:** secciones que sigue cada persona de soporte. Es un **filtro de trabajo, no un permiso**: no entra en `private.mis_secciones()`. RLS: cada uno lee sus filas; se escribe solo por funciones.
- **Quién:** `private.soporte_actual()` = admin, auxiliar o administrativo activo; si no, 42501. Para listas de asistencia y familias el administrativo necesita además la casilla Auxiliar (las funciones existentes lo exigen).
- **Funciones** (`security invoker` → `private`, solo `authenticated`): `soporte_docentes()`, `soporte_secciones()`, `soporte_secciones_elegir(secciones[], sí/no)`, `soporte_asignaciones_docente(docente)`, `soporte_materias()`, `soporte_asistencia_seccion(sección)` (mismo formato que `mis_asignaciones`), `soporte_asignar_seccion(docente, sección, sí/no)`, `soporte_asignar_materia(docente, sección, materia, sí/no)`, `soporte_crear_materia(p)`, `soporte_editar_materia(materia, p)`.
- **Reglas:** asignar una materia asigna también la sección (`docente_seccion` rol `docente`). Quitar una materia con sesiones la deja inactiva (la asistencia no se pierde); sin sesiones se borra; si era la última del docente en esa sección y no es el guía, se le quita la sección. No se quita la sección guía ni una sección con materias. No se desactiva una materia asignada. El código de materia no se edita.
- **Pruebas:** `scripts/probar-soporte.mjs` (58 casos); siguen pasando incidencias 30, encargados 89, asistencia 93, restauración 43, mensajes 84. Huella de Supabase tras aplicar = huella de PGlite (23 funciones y columnas). Prueba real en `begin … rollback` como admin. Asesor de seguridad: solo el aviso previo de *Leaked Password Protection*.
- Las fases 4 y 5 están en la migración siguiente.

## Panel de soporte, fases 4 y 5 (migración `20261219225448_soporte_cierra_autoasignacion.sql`)

Decisión del usuario (19/12/2026): los docentes **ya no eligen** sus secciones ni sus materias; se las asigna el personal de soporte (administrador, auxiliares y administrativos) desde `/soporte`.

- **`private.soy_soporte()`:** verdadero si el usuario es admin, auxiliar o administrativo activo.
- **`elegir_seccion` y `asignar_materia`:** siguen existiendo, pero solo las usa el personal de soporte (para sí mismo). A un docente le responden 42501 «Tus secciones/materias las asigna soporte…». Lo que cada docente ya tenía no se toca. Ahora anotan `asignado_por`.
- **`respaldo_completo()`:** incluye `soporte_secciones`; `restaurar-respaldo.mjs` la restaura al final.
- **Pantallas:** la pestaña «Secciones» del docente ya no muestra la lista para marcar (solo a soporte) y Asistencia ya no ofrece «Elegir mis materias» a los docentes.
- **Pruebas:** `probar-soporte.mjs` 65/65 (incluye fase 4 y respaldo), `probar-asistencia.mjs` y `probar-encargados.mjs` asignan las materias con `soporte_asignar_materia`; incidencias 30, encargados 89, asistencia 93, restauración 44 (compara también `soporte_secciones`), mensajes 84. Huella de Supabase = PGlite; prueba real: un docente recibe 42501 al elegir sección y el respaldo del admin trae `soporte_secciones`.

## Matemática y fortalecimiento según el docente (migración `20261226221717_matematica_fae_un_docente.sql`)

Decisión del usuario (26/12/2026): de 7.º a 9.º, si el **mismo docente** da Matemática (5) y fortalecimiento (1) en la sección, es una sola materia: **Matemática, 6 lecciones**, sin P roja. Solo con **dos docentes distintos** se separan en Matemática (5) y FAE (1).

- **Se decide al consultar**, según las asignaciones activas (`private.asignacion_principal`, `private.asignaciones_unidas`): no cambia tablas ni datos, y al cambiar de docente la división aparece o desaparece sola.
- **`mis_asignaciones` y `soporte_asistencia_seccion`:** columna nueva `unificada`; FAE queda oculta y suma sus lecciones a Matemática. **`sesiones_de`** incluye las sesiones de FAE del mismo docente. **`abrir_sesion`** guarda en Matemática y no repite día y bloque.
- **Sin cambios:** resumen REAC, racha de 3 ausencias, boleta ATO y portal de la familia (ya sumaban las dos).
- **Pruebas:** `scripts/probar-matematica-fae.mjs` (26 casos).

## Descargar la asistencia para el Registro Académico (migración `20261228190620_exportar_asistencia.sql`)

Decisión del usuario (28/12/2026): un docente que usa Boletas y también el Registro Académico no debe pasar lista dos veces.

- **`exportar_asistencia(sección, todas, período, desde, hasta)`:** devuelve en JSON las listas **confirmadas** de una sección. Docente: solo sus materias. `todas = true`: solo administrador y auxiliares (42501 si no). Es una función porque el auxiliar no ve la tabla `estudiantes` y el archivo lleva la cédula. No guarda nada.
- **Pantallas:** «Para el Registro Académico» en Mis secciones y en Soporte → Listas de asistencia, con casillas por sección. Pide una sección a la vez y las junta en el navegador (`lib/asistencia-json.ts`, formato `asistencia-mep` 1.0.0).
- **En el Registro:** Asistencia → «Cargar de Boletas» (`lib/asistencia-importar.ts`). Si cambia el formato, cambiar los dos.
- **Pruebas:** `scripts/probar-exportar-asistencia.mjs`.

## Materias que da cada docente (migración `20261228195100_materias_del_docente.sql`)

Decisión del usuario (28/12/2026): primero se carga qué materia da cada docente; las secciones se asignan después.

- **`docentes.materias`** (códigos): guía para el Panel de soporte, no un permiso. Al asignar una sección, la materia del docente ya sale elegida. Entra sola en `respaldo_completo()`.
- **`soporte_materias_docentes()`** y **`soporte_fijar_materias(docente, códigos)`:** solo admin, auxiliares y administrativos.

## Docentes de apoyo (migración `20261228200505_docentes_de_apoyo.sql`)

Decisión del usuario (28/12/2026): los docentes de apoyo atienden adecuaciones en todo el colegio. Ven y descargan; no cambian nada.

- **`docentes.tipo_personal = 'apoyo'`**, sin combinar con administrador, auxiliar, crear estudiantes ni respaldo (`check`). Se marca en `/admin`.
- **Solo lectura en la base:** el disparador `apoyo_no_escribe` está en todas las tablas de `public`. **Toda migración que cree una tabla termina con `select private.proteger_de_apoyo();`**.
- **Leen por funciones:** `apoyo_secciones()`, `apoyo_estudiantes(sección)` y `exportar_asistencia(…, todas)`. No están en `private.mis_secciones()`: esa función también permite escribir.
- **Pantalla `/apoyo`**, también para auxiliares y administración: secciones por grado, buscador, asistencia por materia y Excel.
- **Boletas ATO:** `apoyo_boletas(sección, id)` (migración `20261228201132`) devuelve la boleta completa, sin las eliminadas; el Excel oficial sale por `/api/boletas/[id]/excel`. Las incidencias de conducta no se muestran a apoyo.
