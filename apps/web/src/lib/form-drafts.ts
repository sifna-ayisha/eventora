export function readFormDraft<T>(key: string): T | null {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : null;
  } catch {
    return null;
  }
}

export function writeFormDraft(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Draft recovery is best effort when browser storage is unavailable.
  }
}

export function clearFormDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore unavailable browser storage.
  }
}
