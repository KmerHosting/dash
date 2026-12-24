import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

// Runtime smoke tests: every page of the dashboard renders in a simulated browser (happy-dom),
// with the network stubbed out.
export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: { conditions: ['browser', 'development'] },
    test: {
      environment: 'happy-dom',
      // Third-party scripts (Cloudflare Turnstile) are never fetched.
      environmentOptions: { happyDOM: { settings: { disableJavaScriptFileLoading: true, handleDisabledFileLoadingAsSuccess: true } } },
      include: ['tests/**/*.test.{ts,tsx}'],
      env: {
        NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.example',
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: 'test-site-key',
      },
      testTimeout: 30_000,
      server: { deps: { inline: [/solid-js/, /@solidjs\/router/] } },
    },
  }),
);
