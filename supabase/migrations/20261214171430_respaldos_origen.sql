-- Origen de cada respaldo completo (2026-12-14).
--   'web'    = respaldo JSON bajado desde "Bitácora y respaldo" (lo anota respaldo_completo()).
--   'github' = respaldo semanal cifrado (pg_dump) del repositorio privado boletas-respaldos;
--              lo anota el flujo de GitHub Actions con la conexión de la base (rol postgres).
-- Los dos cuentan para el aviso de "último respaldo" de la app.

alter table public.respaldos_descargas
  add column if not exists origen text not null default 'web' check (origen in ('web', 'github'));
