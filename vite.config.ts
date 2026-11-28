import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  // Relative asset URLs so the build works under any subpath (GitHub Pages serves it at /Fowl_Play/).
  base: './',
  plugins: [preact()],
  worker: { format: 'es' },
  server: { port: 5173, strictPort: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
} as any);
