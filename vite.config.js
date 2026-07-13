import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

// Four-surface MPA. Builds app/ -> dist/, served by server/index.js
// (JL_UI=dist). Dev mode proxies socket traffic to the running game server.
export default defineConfig({
  root: 'app',
  plugins: [svelte(), tailwindcss()],
  build: {
    outDir: resolve(import.meta.dirname, 'dist'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'app/index.html'),
        host: resolve(import.meta.dirname, 'app/host.html'),
        play: resolve(import.meta.dirname, 'app/play.html'),
        control: resolve(import.meta.dirname, 'app/control.html'),
      },
    },
  },
  server: {
    proxy: {
      '/socket.io': { target: 'http://localhost:3210', ws: true },
    },
  },
});
