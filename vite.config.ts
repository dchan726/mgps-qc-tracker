import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  envPrefix: ['VITE_', 'FIREBASE_'],
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api/hk-holidays': {
        target: 'https://www.1823.gov.hk',
        changeOrigin: true,
        rewrite: () => '/common/ical/tc.json',
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
