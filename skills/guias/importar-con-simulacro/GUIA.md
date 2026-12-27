# Importar con simulacro

El usuario carga un archivo y primero ve qué pasaría. Solo después decide aplicarlo. El simulacro usa **el mismo código** que la carga real, por eso no puede mentir.

## La idea

La función hace todo el trabajo dentro de un bloque. Si es simulacro, al final lanza una excepción propia: la base se deshace, pero la variable con el resumen se conserva. Está en `assets/plantilla-importar.sql`.

## Pasos

1. **Acordar cómo se reconoce cada fila** que ya existe: código, cédula o, en último caso, nombre sin tildes. Con eso se crea la llave `unique`.
2. **Decidir quién gana** cuando el archivo y la app dicen cosas distintas. Preguntarlo: por ejemplo, si un estudiante ya fue trasladado en la app, el archivo no lo devuelve a la sección vieja.
3. **Adaptar la plantilla.** La organización sale de la sesión, nunca del archivo. Se revisa versión y forma antes de tocar nada.
4. **Pantalla en dos pasos:** «Revisar» muestra el resumen y «Cargar» se activa solo después de revisar ese mismo archivo.
5. **El resumen** dice cuántos son nuevos, cambiados, iguales y rechazados, con el número de fila y el motivo en palabras simples.
6. **Probar** (con `@electric-sql/pglite` instalado): `node scripts/probar-importar.mjs assets/plantilla-permisos.sql assets/plantilla-importar.sql`. Comprueba: simulacro sin rastro, carga igual a lo anunciado, repetir sin duplicar, sin permiso y formato malo.

## Cuidados

- Un código de relleno (`0000`) no identifica a nadie: tratarlo como vacío.
- El código de error del simulacro debe ser propio (`ZS001`). Uno de Postgres podría esconder un fallo real.
- Nunca `when others then null`: taparía los errores.
- Si la carga **borra** algo, el simulacro debe decir cuántas filas y la pantalla pedir otra confirmación.
- Las secuencias y las llamadas externas no se deshacen con el bloque.
- Los archivos con datos reales van directo del navegador a la base. No se guardan en el repo ni en el servidor.

## Listo cuando

Cargar el mismo archivo dos veces deja la base igual que cargarlo una vez, y el resumen del simulacro coincide con el de la carga.
