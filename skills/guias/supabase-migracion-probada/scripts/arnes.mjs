// Arnés para probar migraciones de Supabase sin Docker ni conexión: Postgres en memoria (PGlite).
// Preparar una vez, en una carpeta fuera del repo:  npm i @electric-sql/pglite
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

// `migraciones`: una carpeta con .sql (se aplican por nombre) o una lista de archivos. `semilla`: datos FICTICIOS.
export async function crearBase({ migraciones, semilla }) {
  const db = new PGlite();
  // Lo mínimo de Supabase que las migraciones dan por hecho.
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
  const lista = Array.isArray(migraciones) ? migraciones
    : fs.readdirSync(migraciones).filter(f => f.endsWith('.sql')).sort().map(f => path.join(migraciones, f));
  for (const f of lista) {
    try { await db.exec(fs.readFileSync(f, 'utf8')); } catch (e) { throw new Error(`${path.basename(f)}: ${e.message}`); }
  }
  if (semilla) await db.exec(fs.readFileSync(semilla, 'utf8'));
  return db;
}

// Ejecuta como un usuario real de la API: con su rol y su identidad, así las políticas RLS sí actúan.
export async function como(db, usuario, sql, params = []) {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [usuario ?? '']);
  await db.exec(usuario ? 'set role authenticated' : 'set role anon');
  try { const r = await db.query(sql, params); return { filas: r.rows, n: r.affectedRows ?? r.rows.length }; }
  catch (e) { return { filas: [], n: 0, error: e.message, codigo: e.code }; }
  finally { await db.exec('reset role'); }
}

export function contador() {
  let bien = 0, mal = 0;
  return {
    t(nombre, condicion, extra = '') { if (condicion) { bien++; console.log('  ✓', nombre); } else { mal++; console.log('  ✗', nombre, extra); } },
    fin() { console.log(`\n${bien} bien, ${mal} fallas`); process.exit(mal ? 1 : 0); },
  };
}
