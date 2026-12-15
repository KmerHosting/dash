import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import solid from 'vite-plugin-solid';

// The public build-time settings keep the names of the Next.js app (NEXT_PUBLIC_SUPABASE_URL, …).
const envPrefix = 'NEXT_PUBLIC_';

// In production the Rust server (server/) answers every dashboard address with index.html; the
// dev server does the same for addresses that are not files.
const spaFallback: Plugin = {
  name: 'kmerhosting-dash-spa',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const path = (req.url ?? '/').split('?')[0];
      if (req.method === 'GET' && !path.includes('.') && !path.startsWith('/@') && !path.startsWith('/src/') && !path.startsWith('/node_modules/')) {
        req.url = '/index.html';
      }
      next();
    });
  },
};

export default defineConfig({
  envPrefix,
  plugins: [solid(), spaFallback],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  css: {
    // Carbon nests selectors inside @position-try rules, which lightningcss's minifier rejects; it
    // keeps going and drops only those rules (they target the date picker, which the dash does not use).
    lightningcss: { errorRecovery: true },
    preprocessorOptions: {
      scss: {
        // Carbon's Sass still uses a few deprecated functions; the source build hid the same warnings.
        quietDeps: true,
        silenceDeprecations: ['import', 'global-builtin', 'if-function'],
        loadPaths: [fileURLToPath(new URL('./node_modules', import.meta.url))],
      },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4096,
  },
});
