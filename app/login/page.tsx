import LoginForm from './login-form';

// Página de entrada. Si el enlace del correo falló, /auth/confirm redirige aquí con ?error=enlace.
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm enlaceInvalido={error === 'enlace'} />;
}
