import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './' keeps every asset URL relative, so the build works under
// https://polishchukviacheslav.github.io/dev-digest-ai-marketplace/ and any other path.
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 4300, strictPort: true },
  preview: { port: 4300, strictPort: true },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    restoreMocks: true,
  },
});
