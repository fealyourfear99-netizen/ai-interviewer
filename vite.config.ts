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
          'instrument-serif-latin-400-normal',
          'instrument-serif-latin-400-italic',
          'ibm-plex-sans-latin-400-normal',
          'ibm-plex-sans-latin-600-normal',
          'ibm-plex-mono-latin-400-normal',
        ];
        return Object.keys(ctx.bundle)
          .filter(
            (file) =>
              file.endsWith('.woff2') &&
              targetPatterns.some((pattern) => file.includes(pattern)),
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
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'frontend/src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:3001',
      '/auth': 'http://127.0.0.1:3001',
      '/jobs': 'http://127.0.0.1:3001',
      '/billing': 'http://127.0.0.1:3001',
      '/health': 'http://127.0.0.1:3001',
      '/img': 'http://127.0.0.1:3001',
    },
  },
  build: {
    outDir: 'frontend/public',
    emptyOutDir: false,
    assetsDir: 'assets',
    sourcemap: false,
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
