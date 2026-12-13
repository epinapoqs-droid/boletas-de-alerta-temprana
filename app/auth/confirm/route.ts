import { type EmailOtpType } from '@supabase/supabase-js';
import { type NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

// Destino del enlace del correo. Acepta los dos formatos de Supabase:
// - ?code=…              (flujo PKCE, plantilla por defecto)
// - ?token_hash=…&type=… (plantilla personalizada con {{ .TokenHash }})
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const code = searchParams.get('code');
  const tokenHash = searchParams.get('token_hash');
  const type = searchParams.get('type') as EmailOtpType | null;

  const destino = request.nextUrl.clone();
  destino.search = '';
  destino.pathname = '/';

  const supabase = await createClient();
  let ok = false;
  if (code) ok = !(await supabase.auth.exchangeCodeForSession(code)).error;
  else if (tokenHash && type) ok = !(await supabase.auth.verifyOtp({ type, token_hash: tokenHash })).error;

  if (!ok) {
    destino.pathname = '/login';
    destino.searchParams.set('error', 'enlace');
  }
  return NextResponse.redirect(destino);
}
