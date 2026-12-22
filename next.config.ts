import type {NextConfig} from 'next';
import {PHASE_DEVELOPMENT_SERVER} from 'next/constants';

const nextConfig = (phase: string): NextConfig => ({
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  reactStrictMode: true,
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  // Allow access to remote image placeholder.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'picsum.photos',
        port: '',
        pathname: '/**', // This allows any path under the hostname
      },
    ],
  },
  output: 'standalone',
  outputFileTracingRoot: process.cwd(),
  serverExternalPackages: ['@supabase/supabase-js', 'firebase-admin', '@google/genai'],
  outputFileTracingExcludes: {
    '*': [
      'node_modules/typescript/**',
      'node_modules/firebase-tools/**',
      'node_modules/drizzle-kit/**',
      'node_modules/drizzle-orm/**',
      'node_modules/pg/**',
      'node_modules/@types/**',
      'node_modules/eslint/**',
      'node_modules/@swc/**',
      '.next-dev/**',
    ],
  },
  transpilePackages: ['motion'],
  webpack: (config, {dev}) => {
    // HMR is disabled in AI Studio via DISABLE_HMR env var.
    // Do not modify—file watching is disabled to prevent flickering during agent edits.
    if (dev && process.env.DISABLE_HMR === 'true') {
      config.watchOptions = {
        ignored: /.*/,
      };
    }
    return config;
  },
});

export default nextConfig;
