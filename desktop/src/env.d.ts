import type { CastVDesktopApi } from '../electron/types.js';

declare global {
  interface Window {
    castv: CastVDesktopApi;
  }
}

export {};
