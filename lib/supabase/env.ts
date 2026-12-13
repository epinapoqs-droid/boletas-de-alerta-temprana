// Variables públicas de Supabase. Las pone la integración Vercel ↔ Supabase y, en la PC,
// `vercel env pull .env.local`. Nunca se escriben en el repo.
// Se acepta la clave nueva (publishable) o la antigua (anon), según cuál entregue la integración.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '';

export function assertSupabaseEnv() {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error('Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (o _ANON_KEY). Ejecuta `vercel env pull .env.local`.');
  }
}
