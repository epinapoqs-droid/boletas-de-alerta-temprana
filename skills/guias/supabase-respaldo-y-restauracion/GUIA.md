# Respaldo y restauración en Supabase

Un respaldo que nunca se ha restaurado no cuenta como respaldo. El plan gratis de Supabase no ofrece copias descargables: comprobar en su documentación qué incluye hoy el plan del proyecto.

## Tres piezas

| Pieza | Para qué | Referencia |
| --- | --- | --- |
| Respaldo desde la app (JSON) | Que el administrador lo haga con un botón, sin saber de bases de datos | `respaldo_completo` |
| Copia semanal cifrada | Que exista aunque nadie se acuerde | `respaldo.yml` |
| Prueba de restauración | Saber que sirve | `probar-restauracion.mjs`, `probar-restauracion.yml` |

## Respaldo desde la app

1. Una función de la base arma un JSON con formato, versión, fecha, quién lo hizo y **todas** las tablas de la organización. Revisa el permiso adentro.
2. No incluir contraseñas ni el vínculo con la cuenta (`auth_user_id`): se vuelve a crear al entrar.
3. Anotar cada descarga con fecha, tamaño y SHA-256, y avisar en la app si la última tiene más de 7 días.

## Restaurar

1. Un programa convierte el JSON en SQL. Comprueba formato y versión, respeta el orden de las llaves y conserva los mismos ids.
2. Todo en **una transacción**, y al final cuenta las filas de cada tabla. Si algo no calza, no queda nada a medias.
3. Se niega si la organización ya existe y si el archivo de salida quedaría dentro de un repositorio.
4. Restaurar primero en un proyecto de prueba. Sobre la base real, solo con un sí explícito.

## Copia semanal cifrada

- Repositorio **privado**, distinto del de la app. `pg_dump` de la misma versión que la base.
- Se cifra **antes** de subirla (gpg AES-256) y se borra el original.
- Dos secretos que escribe el usuario, nunca Claude: la cadena de conexión (Session pooler) y la frase para cifrar. **Sin la frase no hay forma de abrir la copia**: guardarla también fuera de GitHub.
- La prueba de restauración corre sola después, en un Postgres temporal, y compara conteos.

## Errores vistos

- El secreto quedó con `[YOUR-PASSWORD]`: revisarlo en el primer paso del flujo.
- Se agregó una tabla y no se agregó al respaldo. La prueba debe comparar la lista de tablas, no solo las conocidas.
- Los disparadores bloquean o duplican filas al restaurar: usar una variable de sesión que los ponga en pausa.
- El proyecto gratis se pausa por falta de uso y los respaldos fallan.

## Datos personales

El respaldo contiene todo. Nunca en un repo público, en un chat ni en un correo.

## Listo cuando

Se restauró en una base vacía y cada tabla quedó idéntica, se probó un archivo dañado y no dejó nada a medias, y una persona de la institución sabe dónde está la frase.
