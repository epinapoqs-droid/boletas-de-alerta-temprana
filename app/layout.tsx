import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Boletas de Alerta Temprana',
  description: 'Registro y seguimiento de boletas de alerta temprana oportuna.',
  manifest: '/manifest.webmanifest',
  applicationName: 'Boletas de Alerta Temprana',
  icons: { icon: '/icon.svg', apple: '/icon.svg' },
};

export const viewport: Viewport = { themeColor: '#26323e', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="es"><body>{children}</body></html>;
}
