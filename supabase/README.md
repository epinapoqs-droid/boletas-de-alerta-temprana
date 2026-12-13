# Base de datos (Supabase)

Proyecto Supabase `boletas-ato` (ref `dqmjiqrggztdhqdasdwn`, us-east-1, Postgres 17).

Los archivos de `migrations/` son la fuente de verdad. Cada uno se aplica una sola vez, en orden, con el conector de Supabase (`apply_migration`) o con `supabase db push`. El nombre del archivo lleva la **versión que registró Supabase** al aplicarlo, para que coincida con `supabase_migrations.schema_migrations`.

| Versión | Archivo | Qué hace |
| --- | --- | --- |
| 20261213170430 | `esquema_inicial.sql` | 13 tablas, funciones de acceso, RLS, grants y los 74 indicadores ATO. |
| 20261213170616 | `ajustes_permisos_y_politicas.sql` | Quita privilegios sobrantes (`TRUNCATE`, `REFERENCES`, `TRIGGER`), separa las políticas de administrador por acción y cierra `public.rls_auto_enable()` a la API. |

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

## Quién ve qué (RLS)

Las funciones de acceso están en el esquema `private`, que la API no expone: `mi_docente_id`, `mi_institucion_id`, `soy_admin_de`, `puedo_ver_seccion`, `puedo_ver_estudiante` y `puedo_ver_boleta`.

| Quién | Puede |
| --- | --- |
| Visitante sin sesión (`anon`) | Solo leer `ato_indicadores`. |
| Usuario con sesión cuyo correo no está en `docentes` | Solo leer `ato_indicadores`. |
| Docente | Ver sus secciones (guía o asignadas), los estudiantes con matrícula vigente en ellas y sus boletas. Crear y editar boletas solo de estudiantes matriculados en esas secciones, junto con sus alertas, acciones y contactos. Corregir datos de contacto de sus estudiantes. |
| Administrador del colegio (`es_admin`) | Todo lo de su colegio: crear y editar años, niveles, secciones, docentes, estudiantes y matrículas; borrar boletas de verdad (lo normal es el estado "Eliminada"). |

Comprobado el 2026-12-13 en una base de prueba (PGlite) con dos docentes y un administrador: el docente A no ve ni edita la boleta del docente B, no puede crear boletas en otra sección ni moverlas a otra sección, y no puede crear niveles. El asesor de seguridad de Supabase quedó sin avisos.

## Para agregar un cambio

1. Crear `migrations/<AAAAMMDDHHMMSS>_<nombre>.sql`.
2. Aplicarlo (`apply_migration` o `supabase db push`).
3. Si Supabase registró otra versión, renombrar el archivo con esa versión.
4. Revisar los asesores de seguridad y rendimiento.
