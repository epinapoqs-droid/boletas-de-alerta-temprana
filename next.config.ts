import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['exceljs'],
  // La exportación lee la plantilla con fs: hay que incluirla en la función de Vercel.
  outputFileTracingIncludes: {
    '/api/boletas/[id]/excel': ['./templates/**/*'],
  },
};

export default nextConfig;
