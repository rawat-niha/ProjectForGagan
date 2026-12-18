// Optional fallback: paste your deployed Google Apps Script Web App URL here,
// OR set VITE_APPS_SCRIPT_URL in GitHub Repository Variables (Settings -> Secrets and variables -> Actions -> Variables).
export const DEFAULT_APPS_SCRIPT_URL =
  import.meta.env.VITE_APPS_SCRIPT_URL?.trim() || '';

const CUSTOM_URL_STORAGE_KEY = 'midnight_post_apps_script_url';

export function getAppsScriptUrl(): string {
  if (DEFAULT_APPS_SCRIPT_URL) return DEFAULT_APPS_SCRIPT_URL;
  try {
    return localStorage.getItem(CUSTOM_URL_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function setCustomAppsScriptUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(CUSTOM_URL_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(CUSTOM_URL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}
