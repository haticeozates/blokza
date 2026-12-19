/**
 * Storage key recording whether the user has an active or recent Firebase Auth
 * session on this browser/device. When absent, guest sessions skip loading the
 * Firebase Auth SDK on startup for zero initial Firebase bundle cost.
 */
export const AUTH_HINT_KEY = 'blokza_auth_hint';

/**
 * Resolves `window.localStorage` safely without throwing in private browsing,
 * restricted WebViews, or non-browser environments.
 */
function resolveLocalStorage(): Storage | null {
  try {
    if (typeof globalThis === 'undefined' || !('localStorage' in globalThis)) {
      return null;
    }
    return globalThis.localStorage;
  } catch {
    return null;
  }
}

/**
 * Fault-tolerant wrapper around `localStorage` with typed integer/JSON parsing,
 * radix-safe parsing, finite checks, and optional range clamping.
 */
export const safeStorage = {
  /**
   * Reads a raw string value from `localStorage`, returning `null` if unavailable
   * or if storage access throws.
   *
   * @param key - Storage key to read.
   * @returns Stored string value or `null`.
   */
  getItem(key: string): string | null {
    try {
      const storage = resolveLocalStorage();
      return storage ? storage.getItem(key) : null;
    } catch {
      return null;
    }
  },

  /**
   * Persists a string value to `localStorage`, swallowing quota and security errors.
   *
   * @param key - Storage key to write.
   * @param value - String payload to persist.
   * @returns `true` if the write succeeded, `false` otherwise.
   */
  setItem(key: string, value: string): boolean {
    try {
      const storage = resolveLocalStorage();
      if (!storage) return false;
      storage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Removes a key from `localStorage`, swallowing security/environment errors.
   *
   * @param key - Storage key to remove.
   * @returns `true` if the removal succeeded, `false` otherwise.
   */
  removeItem(key: string): boolean {
    try {
      const storage = resolveLocalStorage();
      if (!storage) return false;
      storage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },

  /**
   * Reads and parses a base-10 integer from `localStorage`. Falls back safely
   * when missing, malformed, or `NaN`, and clamps to optional `[min, max]` bounds.
   *
   * @param key - Storage key to read.
   * @param fallback - Value returned when missing or invalid.
   * @param min - Optional inclusive lower bound.
   * @param max - Optional inclusive upper bound.
   * @returns Parsed and clamped integer, or `fallback`.
   */
  getInt(key: string, fallback: number, min?: number, max?: number): number {
    const raw = this.getItem(key);
    if (raw === null) return fallback;

    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed)) return fallback;

    let result = parsed;
    if (typeof min === 'number' && Number.isFinite(min)) {
      result = Math.max(min, result);
    }
    if (typeof max === 'number' && Number.isFinite(max)) {
      result = Math.min(max, result);
    }
    return result;
  },

  /**
   * Reads and parses a JSON value from `localStorage`, returning `fallback` when
   * missing, malformed, or `null`.
   *
   * @typeParam T - Expected parsed shape.
   * @param key - Storage key to read.
   * @param fallback - Value returned if the key is absent or invalid JSON.
   * @returns Parsed JSON value or `fallback`.
   */
  getJson<T>(key: string, fallback: T): T {
    const raw = this.getItem(key);
    if (raw === null) return fallback;

    try {
      const parsed: unknown = JSON.parse(raw);
      return parsed === null ? fallback : (parsed as T);
    } catch {
      return fallback;
    }
  },
};
