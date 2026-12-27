# Bitácora con mapa

Para que cualquiera, persona o IA, retome un proyecto sin leerlo todo. La bitácora crece; el mapa dice en qué líneas está cada cosa.

## Archivos

| Archivo | Qué lleva |
| --- | --- |
| `PROYECTO-<nombre>.md` | La bitácora: datos fijos, decisiones e historial. Es la fuente de verdad. |
| `MAPA-….json` | El índice. Lo genera el programa; nunca se edita a mano. |
| `PENDIENTES-<nombre>.md` | Solo lo que falta. Al terminar algo, se borra de aquí y se anota en la bitácora. |
| `02-handoffs/HANDOFF-<fecha>.md` | Resumen para retomar una sesión larga. Manda el más reciente. |
| `LEEME-CARPETA.md` | Qué hay en cada carpeta y qué no se debe mover. |

## Al empezar una sesión

1. Leer el mapa y buscar por tema, fecha o commit.
2. Abrir la bitácora **solo** en esas líneas. Si no calzan, buscar el texto de «buscar» y regenerar el mapa.
3. Leer los pendientes y el último traspaso.

## Al terminar

1. Agregar a la bitácora: fecha y hora, qué se pidió, qué se hizo, cómo se comprobó, commits y qué falta. Las decisiones llevan **quién** decidió.
2. Actualizar los pendientes.
3. Regenerar el mapa: `python3 scripts/mapa_bitacora.py PROYECTO-X.md --temas temas.json`.
4. Si la sesión fue larga, dejar un traspaso.

## Formato que entiende el mapa

`## ` para secciones, `### AAAA-MM-DD …` para cada sesión, viñetas con el título en negrita y commits entre comillas invertidas. Los temas se definen en `temas.json`, con las palabras que los delatan.

## Reglas

- Escribir lo que pasó, no lo que se planeaba: «probado», «sin enviar» y «falta ver con sesión» son cosas distintas.
- Nunca claves, contraseñas ni datos personales.
- No reescribir la historia. Si algo cambió, se agrega una línea nueva.
- Una sola fuente de verdad: los demás documentos apuntan a la bitácora, no la copian.

## Listo cuando

Alguien que no estuvo puede decir en cinco minutos qué está publicado, qué falta y por dónde seguir.
