import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(rootDir, 'src/shared'),
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    // Transform the entry module before the first page request so a cold dev server does not stall e2e page loads (D-040).
    warmup: { clientFiles: ['./src/client/main.ts'] },
  },
  // Pre-bundle heavy dependencies at startup instead of on first import.
  optimizeDeps: { include: ['three', 'lil-gui', '@colyseus/sdk'] },
});
