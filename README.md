# Boletas de Alerta Temprana (ATO) — versión web

App Next.js para llenar las boletas de alerta temprana (ATO) del MEP, con Supabase (base de datos e inicio de sesión) y Vercel (publicación).

> **Este repositorio es público.** Nunca se suben datos reales de estudiantes: ni Excel con nombres, ni bases SQLite, ni respaldos JSON, ni archivos `.env`. El `.gitignore` los bloquea.

## Ramas

| Rama | Contenido |
| --- | --- |
| `main` | Esta app Next.js (en construcción hacia Supabase + Vercel). |
| `estatica-github-pages` | Versión estática anterior, publicada en GitHub Pages: https://epinapoqs-droid.github.io/boletas-de-alerta-temprana/ |

## Origen del código

El código de `app/`, `lib/`, `public/`, `templates/` y los archivos de configuración se copió el 2026-12-13 de la app local `boletas-de-alerta-temprana` (Next.js + SQLite, puerto 3001). No se copiaron `data/`, `node_modules/`, `.next/` ni `paquete-portable/`. La app local no se modifica desde aquí.

Por ahora la app todavía usa SQLite (`lib/db.ts`); el siguiente paso es cambiarla a Supabase (`@supabase/ssr`) con inicio de sesión por correo.

## Uso local

```bash
npm install
npm run dev   # http://localhost:3002
```

## Plantilla

`templates/BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA (6).xlsx` es la plantilla vacía oficial de la boleta ATO (sin datos de estudiantes).
