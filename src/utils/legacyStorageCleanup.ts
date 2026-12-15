/**
 * Removes localStorage keys that old versions wrote but nothing reads any more,
 * so users get that storage space back.
 *
 * - `eformsign_quote_temp_save`: written by the removed header button 「임시저장」.
 *   It held a full copy of the quote (meta incl. the seal image data URL, items,
 *   category labels) and was never read back.
 *
 * Safe to run on every app start: removeItem is a no-op when the key is missing.
 * Never throws (storage can be blocked, e.g. in some private windows).
 */
export const LEGACY_STORAGE_KEYS = ['eformsign_quote_temp_save'] as const;

export function removeLegacyStorageKeys(storage?: Pick<Storage, 'removeItem'>): void {
  for (const key of LEGACY_STORAGE_KEYS) {
    try {
      // Reading window.localStorage itself can throw (SecurityError), so resolve it inside try.
      (storage ?? globalThis.localStorage).removeItem(key);
    } catch {
      // Storage blocked or unavailable: nothing to clean up, keep the app running.
    }
  }
}
