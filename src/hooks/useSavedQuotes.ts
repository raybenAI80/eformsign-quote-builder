import { useState, useCallback, useRef } from 'react';
import { SavedQuote, QuoteMeta, QuoteItem } from '../types';
import { logUsage } from '../utils/usageLog';

const SAVED_QUOTES_KEY = 'eq_saved_quotes';
const SAVED_QUOTES_LIMIT = 50;

const generateId = (): string => {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
};

function loadFromStorage(): SavedQuote[] {
  try {
    const raw = localStorage.getItem(SAVED_QUOTES_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedQuote[];
  } catch {
    return [];
  }
}

/** Returns false when the browser refused the write (usually QuotaExceededError). */
function saveToStorage(quotes: SavedQuote[]): boolean {
  try {
    localStorage.setItem(SAVED_QUOTES_KEY, JSON.stringify(quotes));
    return true;
  } catch (err) {
    console.warn('[useSavedQuotes] localStorage write failed', err);
    return false;
  }
}

export function useSavedQuotes() {
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>(() => loadFromStorage());
  // Latest list, readable synchronously so the write result is known before setState.
  const quotesRef = useRef<SavedQuote[]>(savedQuotes);

  // Write first; update state only if the write succeeded so state always matches storage.
  const commit = useCallback((next: SavedQuote[]): boolean => {
    if (!saveToStorage(next)) return false;
    quotesRef.current = next;
    setSavedQuotes(next);
    return true;
  }, []);

  /** Returns the new quote id, or null when the browser storage is full and nothing was saved. */
  const saveQuote = useCallback(
    (
      name: string,
      meta: QuoteMeta,
      items: QuoteItem[],
      summary?: { msrpSum: number; offerSum: number; grand: number }
    ): string | null => {
      const entry: SavedQuote = {
        id: generateId(),
        name: name.trim() || `견적서 ${new Date().toLocaleDateString('ko-KR')} ${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}`,
        meta: JSON.parse(JSON.stringify(meta)),
        items: JSON.parse(JSON.stringify(items)),
        savedAt: new Date().toISOString(),
        summary,
      };
      const next = [entry, ...quotesRef.current].slice(0, SAVED_QUOTES_LIMIT);
      if (!commit(next)) return null;
      void logUsage('quote_save', { item_count: items.length });
      return entry.id;
    },
    [commit]
  );

  /** Returns false when the write failed; the list then stays unchanged. */
  const removeSavedQuote = useCallback(
    (id: string): boolean => commit(quotesRef.current.filter(q => q.id !== id)),
    [commit]
  );

  /** Returns false when the write failed; the list then stays unchanged. */
  const renameSavedQuote = useCallback(
    (id: string, name: string): boolean =>
      commit(quotesRef.current.map(q => (q.id === id ? { ...q, name: name.trim() || q.name } : q))),
    [commit]
  );

  const getSavedQuote = useCallback(
    (id: string): SavedQuote | undefined => {
      return savedQuotes.find(q => q.id === id);
    },
    [savedQuotes]
  );

  return {
    savedQuotes,
    saveQuote,
    removeSavedQuote,
    renameSavedQuote,
    getSavedQuote,
  };
}
