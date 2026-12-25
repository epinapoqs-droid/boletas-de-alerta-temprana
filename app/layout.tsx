import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';
import './estilo.css';

// Inter, la misma letra del Registro, incluida en el proyecto (licencia OFL en app/fonts): no depende de internet.
const letra = localFont({ src: './fonts/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--letra', display: 'swap' });

export const metadata: Metadata = {
  title: 'SAAT — Sistema de Asistencia y Alertas Tempranas',
  description: 'Asistencia, alertas tempranas (boletas ATO), conducta y comunicación con las familias.',
  manifest: '/manifest.webmanifest',
  applicationName: 'SAAT',
  icons: { icon: [{ url: '/icon.svg', type: 'image/svg+xml' }, { url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }] },
  appleWebApp: { capable: true, title: 'SAAT', statusBarStyle: 'default' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = { themeColor: '#071120', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es" className={letra.variable}><body>{children}</body></html>;
}
