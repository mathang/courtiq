import { defineConfig } from 'vite';
import path from 'node:path';

export default defineConfig({
  root: '.',
  plugins: [{
    name: 'dunk-film-directory-index',
    configureServer(server) {
      // Vite's SPA fallback intercepts directory indexes in public during development.
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', 'http://localhost');
        if (/^\/dunks(?:\/arena)?\/?$/.test(url.pathname)) {
          if (!url.pathname.endsWith('/')) {
            response.writeHead(301, {Location: url.pathname + '/' + url.search}).end();
            return;
          }
          request.url = url.pathname + 'index.html' + url.search;
        }
        next();
      });
    },
  }],
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, 'shared'),
      '@client': path.resolve(__dirname, 'client'),
      '@content': path.resolve(__dirname, 'content'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/ws': {
        target: 'ws://localhost:8787',
        ws: true,
      },
      '/api': {
        target: 'http://localhost:8787',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        game: path.resolve(__dirname, 'index.html'),
        playerLab: path.resolve(__dirname, 'player-lab.html'),
      },
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
