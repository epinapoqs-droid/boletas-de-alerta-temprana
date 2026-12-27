# Permisos por rol en Supabase

La base decide quién ve qué, no la pantalla. Aunque alguien llame a la API por su cuenta, solo recibe lo suyo.

## Antes de escribir SQL

Hacer con el usuario una tabla de **quién / qué ve / qué puede cambiar**, con cada rol, la persona sin sesión y la persona dada de baja. Si una casilla no está clara, preguntar: es una decisión de la institución, no técnica.

## Pasos

1. Partir de `assets/plantilla-permisos.sql` y cambiar los nombres. Toda tabla con datos lleva, directa o por su grupo, la organización dueña.
2. Crear funciones de **conjunto** en el esquema `private`: «mis grupos», «organizaciones que administro». Van con `security definer`, `set search_path = ''` y nombres completos (`public.tabla`).
3. Activar RLS en **todas** las tablas. Una tabla con RLS y sin políticas queda cerrada; una sin RLS queda abierta.
4. Una política por tabla y por acción. Lectura: `using (grupo_id in (select private.mis_grupos()))`.
5. Quitar los privilegios que Supabase da por defecto y conceder solo los que usa la app. `anon` no recibe nada, salvo catálogos públicos.
6. Probar con `scripts/probar-permisos.mjs`, adaptado a los roles reales, y revisar el asesor de seguridad de Supabase.

## Errores que cuestan caro

- **Llamar una función con columnas de la fila en la lectura** (`using (puedo_ver(id))`). Se ejecuta fila por fila. En SAAT la lista del administrador tardaba unos 556 ms con unas 570 boletas; con conjuntos fue de 30 a 70 veces más rápida.
- **`for all` para el administrador** encima de una política de lectura: se evalúan las dos. Separar por acción.
- **Olvidar `with check`** al editar: permite mover una fila a un grupo ajeno.
- **Dejar que cada persona edite su propia fila** con la columna de rol incluida: se vuelve administradora.
- **`security definer` sin quitar `execute` a `public`**: la función queda abierta.
- **Probar con `insert … select`**: puede dar 0 filas porque RLS oculta el origen, y parecer que la política funciona. Usar ids directos.
- **Usar la clave secreta en el navegador**: se salta todos los permisos. Solo en el servidor.

## Al cambiar políticas que ya están en uso

Guardar una huella (md5) de lo que ve cada usuario antes y después. Deben ser iguales, salvo lo que se quiso cambiar.

## Listo cuando

Cada casilla de la tabla de roles tiene una prueba que pasa, incluidas las que deben ser rechazadas, y existe una prueba con una segunda organización.
