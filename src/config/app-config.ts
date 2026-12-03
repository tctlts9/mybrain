/**
 * Centralized application default configuration (`src/config/app-config.ts`).
 * Static defaults live directly in this single config file without custom `import.meta.env.VITE_*` variables.
 */

export interface AppConfig {
  appName: string;
  baseUrl: string;
  contactEmail: string;
  supportEmail: string;
  ttsApiUrl: string;
}

export const DEFAULT_CONTACT_EMAIL = 'tctlts9@gmail.com';
export const DEFAULT_SUPPORT_EMAIL = 'tct551966@gmail.com';

const normalizeBaseUrl = (rawBase: string | undefined): string => {
  const trimmed = (rawBase ?? '/').trim();
  if (!trimmed) return '/';
  return trimmed.endsWith('/') ? trimmed : `${trimmed}/`;
};

export const appConfig: AppConfig = {
  appName: 'MY BRAIN ACADEMY',
  baseUrl: normalizeBaseUrl(import.meta.env.BASE_URL),
  contactEmail: DEFAULT_CONTACT_EMAIL,
  supportEmail: DEFAULT_SUPPORT_EMAIL,
  ttsApiUrl: '',
};

/**
 * Resolves a path inside `public/` against `import.meta.env.BASE_URL` so static assets
 * work identically at root `/` (Ubuntu/Nginx) and subpaths (e.g. `/repo-name/` on GitHub Pages).
 */
export function resolvePublicAssetUrl(assetPath: string): string {
  if (!assetPath) return appConfig.baseUrl;
  if (
    /^(https?:)?\/\//i.test(assetPath) ||
    assetPath.startsWith('data:') ||
    assetPath.startsWith('blob:')
  ) {
    return assetPath;
  }
  const cleanAsset = assetPath.replace(/^\.\//, '').replace(/^\/+/, '');
  return `${appConfig.baseUrl}${cleanAsset}`;
}
