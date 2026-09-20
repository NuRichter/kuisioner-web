/**
 * Pembungkus localStorage yang tidak pernah melempar. Bila penyimpanan browser
 * dimatikan, aplikasi tetap berjalan sepenuhnya mengandalkan server.
 */
const SESSION_KEY = "kuisioner:session";
const THEME_KEY = "kuisioner:theme";

export interface LocalSession {
  sessionId: string;
  variant: "A" | "B";
  updatedAt: string;
}

let storageAvailable: boolean | null = null;

export function isStorageAvailable(): boolean {
  if (storageAvailable !== null) return storageAvailable;
  try {
    const probe = "__kuisioner_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  return storageAvailable;
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRaw(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* diabaikan: jalur server tetap menyimpan draf */
  }
}

export function loadLocalSession(): LocalSession | null {
  const raw = readRaw(SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as LocalSession;
    return parsed?.sessionId ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLocalSession(session: LocalSession): void {
  writeRaw(SESSION_KEY, JSON.stringify(session));
}

export function clearLocalSession(): void {
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* diabaikan */
  }
}

export function loadTheme(): "light" | "dark" | null {
  const value = readRaw(THEME_KEY);
  return value === "light" || value === "dark" ? value : null;
}

export function saveTheme(theme: "light" | "dark"): void {
  writeRaw(THEME_KEY, theme);
}
