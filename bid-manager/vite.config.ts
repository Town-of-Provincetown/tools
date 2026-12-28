import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    // The styles are published with the Design System, not with this tool.
    proxy: {
      '/design-system': { target: 'https://town-of-provincetown.github.io', changeOrigin: true }
    }
  }
});
