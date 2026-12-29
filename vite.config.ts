import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function preloadDossierFonts(): Plugin {
  return {
    name: 'roundone-preload-dossier-fonts',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const targetPatterns = [
          'wix-madefor-display-latin-wght-normal',
          'wix-madefor-text-latin-wght-normal',
          'ibm-plex-mono-latin-400-normal',
        ];
        return Object.keys(ctx.bundle)
          .filter(
            (file) =>
              file.endsWith('.woff2') && targetPatterns.some((pattern) => file.includes(pattern)),
          )
          .sort()
          .map((file) => ({
            tag: 'link',
            attrs: {
              rel: 'preload',
              href: `/${file.replace(/^\/+/, '')}`,
              as: 'font',
              type: 'font/woff2',
              crossorigin: '',
            },
            injectTo: 'head' as const,
          }));
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), preloadDossierFonts()],
  publicDir: false,
  worker: { format: 'es' },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'frontend/src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '^/(api|jobs|i|interviews|candidates|billing|org|public|question-bank|usage|health|img)(?:/|[?]|$)':
        'http://127.0.0.1:3001',
      '^/auth/(?!callback(?:[/?]|$))': 'http://127.0.0.1:3001',
    },
  },
  build: {
    outDir: 'frontend/public',
    emptyOutDir: false,
    assetsDir: 'assets',
    sourcemap: process.env.PRIVATE_INCIDENT_MAPS === '1' ? 'hidden' : false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/motion')) return 'motion';
          if (id.includes('node_modules/animejs')) return 'anime';
          if (id.includes('node_modules/react-router')) return 'router';
          if (id.includes('node_modules/lucide-react')) return 'icons';
        },
      },
    },
  },
});
