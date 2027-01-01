# Boletas de Alerta Temprana (ATO) — versión web

App Next.js para llenar las boletas de alerta temprana (ATO) del MEP, con Supabase (base de datos e inicio de sesión) y Vercel (publicación).

> **Este repositorio es público.** Nunca se suben datos reales de estudiantes: ni Excel con nombres, ni bases SQLite, ni respaldos JSON, ni archivos `.env`. El `.gitignore` los bloquea.

## Ramas

| Rama | Contenido |
| --- | --- |
| `main` | Esta app Next.js con Supabase (falta publicarla en Vercel). |
| `estatica-github-pages` | Versión estática anterior, publicada en GitHub Pages: https://epinapoqs-droid.github.io/boletas-de-alerta-temprana/ |

## Origen del código

El código de `app/`, `lib/`, `public/`, `templates/` y los archivos de configuración se copió el 2026-12-13 de la app local `boletas-de-alerta-temprana` (Next.js + SQLite, puerto 3001). No se copiaron `data/`, `node_modules/`, `.next/` ni `paquete-portable/`. La app local no se modifica desde aquí.

Desde el 2026-12-13 la app usa **Supabase** en lugar de SQLite (ver `supabase/README.md`).

## Cómo funciona la versión web

- **Entrada con usuario y contraseña** (cambio del 2026-12-13): el usuario es el correo institucional. Las cuentas las crea el administrador del colegio en `/admin`; no hay registro libre. Cuando el correo está en la tabla `docentes`, la base lo reconoce y le muestra solo sus secciones.
- **Panel de administración (`/admin`, solo `es_admin`):** lista de docentes con estado de su cuenta y último ingreso; crear cuentas (todas las que faltan o las elegidas) con *nombre + inicial del primer apellido + 3 números al azar*; escribir una contraseña a mano; bloquear y desbloquear; agregar un docente; descargar un Excel con las credenciales recién creadas (no se guardan).
- **Mi contraseña (`/cuenta`):** cada docente cambia la suya. El patrón es fácil de adivinar: conviene cambiarlo.
- **Permisos en la base (RLS):** cada consulta usa la sesión del docente; Supabase decide qué filas ve. La app nunca usa la clave `service_role`.
- **Lo que hace el docente:** ver sus secciones y estudiantes, corregir datos de contacto, crear y editar boletas, marcarlas como eliminadas y descargarlas en la plantilla Excel ATO.
- **Lo que ya no hace el docente:** crear o borrar secciones y estudiantes, ni importar Excel. Esos datos vienen de la base escolar del colegio (JSON 1.0.0 del Registro), que carga el administrador.

| Archivo | Para qué |
| --- | --- |
| `proxy.ts`, `lib/supabase/proxy.ts` | Renueva la sesión en cada petición y manda a `/login` a quien no la tenga (la API responde 401). |
| `lib/supabase/server.ts`, `client.ts`, `env.ts` | Clientes de Supabase para el servidor y el navegador. |
| `lib/session.ts` | `requireDocente()`: comprueba la sesión y busca al docente; traduce errores de la base. |
| `app/login/`, `app/auth/signout` | Entrada con correo y contraseña, y salida. `app/auth/confirm` queda para enlaces de correo (no se usa hoy). |
| `app/admin`, `app/api/admin/*`, `lib/admin.ts`, `lib/supabase/admin.ts` | Panel de administración. Las rutas comprueban `es_admin` y solo tocan docentes del colegio del admin; usan la clave secreta solo en el servidor. |
| `app/cuenta` | Cambiar la propia contraseña. |
| `app/api/*` | Secciones, estudiantes, boletas y exportación a Excel, sobre Supabase. |

## Variables de entorno

Ver `.env.example`. **Nunca** se escriben en el repo: las crea la integración Vercel ↔ Supabase y en la PC se bajan con `vercel env pull .env.local`.

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (o `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
- `SUPABASE_SECRET_KEY` — **solo servidor**, para el panel de administración. La pega el dueño de la cuenta en Vercel; nunca va al repo ni al navegador.

## Uso local

```bash
npm install
vercel env pull .env.local   # una vez, para tener las variables
npm run dev                  # http://localhost:3002
```

## Plantilla

`templates/BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA (6).xlsx` es la plantilla vacía oficial de la boleta ATO (sin datos de estudiantes).

## Mapa del código

[`MAPA-CODIGO.md`](MAPA-CODIGO.md) relaciona cada pantalla con sus rutas, funciones y tablas, y dice en qué línea nace cada mensaje de error. Empezar por ahí para ubicar una falla.

- `npm run mapa` lo actualiza, junto con el índice de los archivos que tienen etiquetas `// MARK: Título`.
- `npm run mapa:revisar` avisa si quedó viejo.
- Al agregar una parte nueva a un archivo de más de 200 líneas, ponerle su etiqueta.

## Índice de skills

El código es la fuente de skills reutilizables para Claude. [`skills/INDICE.md`](skills/INDICE.md) dice cuáles son, su estado y de qué archivos salen.

```bash
npm run skills            # actualiza el índice y construye las skills en ../skills-construidas
npm run skills:revisar    # solo comprueba (etiquetas, rutas, datos sensibles, índice al día)
```

- Etiqueta de archivo: `// @skill: nombre` en las primeras líneas. De un tramo: `// @skill-inicio: nombre` y `// @skill-fin: nombre`.
- Skill nueva: agregarla en `skills/indice.json`, etiquetar su código y escribir `skills/guias/<nombre>/GUIA.md`. Sin guía, sale como borrador.
- Las migraciones aplicadas no se etiquetan: sus funciones se nombran en `skills/indice.json`.
