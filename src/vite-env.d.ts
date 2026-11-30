/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly VITE_NJS_BLOG_HOME_URL?: string;
  readonly VITE_NJS_SMS_NUMBER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
