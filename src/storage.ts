// Saved progress and settings. The game still works if storage is unavailable.
export function load(key: string, fallback: number): number {
  try {
    const value = Number(localStorage.getItem(`tiffin.${key}`) ?? fallback);
    return Number.isInteger(value) && value >= 0 ? value : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, value: number): void {
  try {
    localStorage.setItem(`tiffin.${key}`, String(value));
  } catch {
    // ignore: progress just isn't kept
  }
}

export function loadJSON<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`tiffin.${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(`tiffin.${key}`, JSON.stringify(value));
  } catch {
    // ignore: progress just isn't kept
  }
}
