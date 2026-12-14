/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string
  readonly VITE_USE_MOCK?: string
}

/** True in demo builds (an in-browser mock API answers requests), false in builds for the real backend. Set at build time. */
declare const __USE_MOCK__: boolean
