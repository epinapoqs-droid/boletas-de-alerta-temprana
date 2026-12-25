import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './talonario.css';

// Letra propia de SAAT, incluida en el proyecto (licencia OFL en app/fonts): no depende de internet.
const letra = localFont({
  src: [
    { path: './fonts/barlow-semi-condensed-latin-400-normal.woff2', weight: '400' },
    { path: './fonts/barlow-semi-condensed-latin-500-normal.woff2', weight: '500' },
    { path: './fonts/barlow-semi-condensed-latin-600-normal.woff2', weight: '600' },
    { path: './fonts/barlow-semi-condensed-latin-700-normal.woff2', weight: '700' },
  ],
  variable: '--letra', display: 'swap',
});

export const metadata: Metadata = {
  title: 'SAAT — Sistema de Asistencia y Alertas Tempranas',
  description: 'Asistencia, alertas tempranas (boletas ATO), conducta y comunicación con las familias.',
  manifest: '/manifest.webmanifest',
  applicationName: 'SAAT',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }] },
  appleWebApp: { capable: true, title: 'SAAT', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#eaedee', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" className={letra.variable}><body>{children}</body></html>;
}
