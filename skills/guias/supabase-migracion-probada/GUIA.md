# Migración probada antes de tocar la base real

Un cambio de base se escribe en un archivo, se prueba con datos ficticios, se aplica con permiso y se comprueba. No necesita Docker.

## Pasos

1. **Escribir** `supabase/migrations/<AAAAMMDDHHMMSS>_<nombre>.sql`. Al inicio, un comentario con qué cambia, por qué y quién lo decidió. Nunca editar una migración ya aplicada: se hace otra.
2. **Preparar la prueba** fuera del repo: `npm i @electric-sql/pglite` y copiar `scripts/arnes.mjs`. `crearBase` levanta Postgres en memoria, imita lo mínimo de Supabase y aplica **todas** las migraciones en orden.
3. **Probar** con `como(db, usuario, sql)`, que ejecuta con el rol y la identidad de esa persona: lo que debe funcionar, lo que debe rechazarse y lo que ya funcionaba antes.
4. **Mostrar** al usuario qué cambia, en palabras simples. Si borra o modifica datos, decir cuántas filas y hacer un respaldo. Esperar un sí.
5. **Aplicar** exactamente el mismo SQL (`apply_migration` o `supabase db push`). De una en una.
6. **Comprobar** que la base real quedó igual que la de prueba: comparar `md5(prosrc)` de las funciones tocadas y las políticas de `pg_policies`.
7. **Probar en la base real sin dejar rastro**: `begin; set local role authenticated; select set_config('request.jwt.claim.sub', '<uuid>', true); … rollback;`
8. **Cerrar**: renombrar el archivo con la versión que registró Supabase, revisar los asesores de seguridad y rendimiento, y anotar en la bitácora.

## Ejemplo mínimo

```js
import { crearBase, como, contador } from './arnes.mjs';
const db = await crearBase({ migraciones: 'ruta/supabase/migrations', semilla: 'ruta/supabase/seed.sql' });
const { t, fin } = contador();
const r = await como(db, usuarioSinPermiso, 'select * from tabla_privada');
t('sin permiso no ve nada', r.filas.length === 0);
fin();
```

## Lo que suele fallar

- **`create extension pgcrypto`** en PGlite: no hace falta, `gen_random_uuid()` ya viene.
- **Cambiar las columnas que devuelve una función**: `create or replace` lo rechaza. Hay que hacer `drop` y volver a dar los `grant`.
- **Después de un error dentro de una transacción** hay que hacer `rollback` antes de seguir.
- **`apply_migration` pone su propia hora**: si no se renombra el archivo, después se intenta aplicar otra vez.
- **Una tabla nueva** debe entrar también en el respaldo, la restauración y sus pruebas.
- **PGlite no imita todo**: `pg_cron`, Auth, Storage y la carga con muchos usuarios se prueban aparte.

## Listo cuando

Pasan las pruebas nuevas y las anteriores, las huellas coinciden y el archivo del repo tiene la misma versión que la base.
