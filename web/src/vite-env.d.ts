/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly NEXT_PUBLIC_SUPABASE_URL?: string;
  readonly NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly NEXT_PUBLIC_TURNSTILE_SITE_KEY?: string;
  readonly NEXT_PUBLIC_LXC_URL?: string;
  readonly NEXT_PUBLIC_ADMIN_URL?: string;
  readonly NEXT_PUBLIC_FORUM_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
