/// <reference types="vite/client" />

// Build-time constant injected by vite.config.ts `define`.
declare const __BUILD_TARGET__: string;

interface ImportMetaEnv {
  /** Build flavour: 'web' | 'crazygames' | 'none'. */
  readonly VITE_TARGET?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
