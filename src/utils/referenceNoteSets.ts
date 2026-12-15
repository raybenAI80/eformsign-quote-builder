// Per-plan-type reference-note sets (충전형·구독형·구축형): built-in text and the user's saved custom set (browser localStorage).
import { ONPREM_OPTIONAL_NOTES, ONPREM_REFERENCE_NOTES, PREPAID_REFERENCE_NOTES, SUBSCRIPTION_REFERENCE_NOTES } from '../constants';

export type NoteSetType = 'prepaid' | 'subscription' | 'onprem';

export const NOTE_SET_TYPES: readonly NoteSetType[] = ['prepaid', 'subscription', 'onprem'];

export const CUSTOM_NOTES_KEYS: Record<NoteSetType, string> = {
  prepaid: 'eformsign_custom_reference_notes_prepaid',
  subscription: 'eformsign_custom_reference_notes_subscription',
  onprem: 'eformsign_custom_reference_notes_onprem',
};
/** Key used before the two sets were split. It is read as the prepaid custom set and never deleted. */
export const LEGACY_CUSTOM_NOTES_KEY = 'eformsign_custom_reference_notes';

const BUILT_IN_NOTES: Record<NoteSetType, readonly string[]> = {
  prepaid: PREPAID_REFERENCE_NOTES,
  subscription: SUBSCRIPTION_REFERENCE_NOTES,
  onprem: ONPREM_REFERENCE_NOTES,
};

export const builtInNotes = (type: NoteSetType): string[] => [...BUILT_IN_NOTES[type]];

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string');

const readKey = (key: string): string[] | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isStringArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

/** The saved custom set for a type, or null when none (or the stored value is broken). */
export const readCustomNotes = (type: NoteSetType): string[] | null => {
  const own = readKey(CUSTOM_NOTES_KEYS[type]);
  if (own) return own;
  return type === 'prepaid' ? readKey(LEGACY_CUSTOM_NOTES_KEY) : null;
};

/** Saved custom set if present, else the built-in set. */
export const notesForType = (type: NoteSetType): string[] => readCustomNotes(type) ?? builtInNotes(type);

/** Returns false when the browser refuses the write (private mode, quota). */
export const writeCustomNotes = (type: NoteSetType, notes: ReadonlyArray<string>): boolean => {
  try {
    localStorage.setItem(CUSTOM_NOTES_KEYS[type], JSON.stringify(notes));
    return true;
  } catch {
    return false;
  }
};

export const sameNotes = (a: ReadonlyArray<string> | undefined, b: ReadonlyArray<string> | undefined): boolean => {
  const x = a ?? [];
  const y = b ?? [];
  return x.length === y.length && x.every((n, i) => n === y[i]);
};

export interface OptionalNote {
  id: string;
  label: string;
  text: string;
}

/** 기본 세트에 없고 필요할 때만 한 번에 덧붙이는 문구(구축형 「가견적」 등). 다른 요금제는 아직 없다. */
export const optionalNotes = (type: NoteSetType): readonly OptionalNote[] => (type === 'onprem' ? ONPREM_OPTIONAL_NOTES : []);

/** 문구를 참고사항 끝에 덧붙인다. 같은 문장이 이미 있으면(앞뒤 공백 무시) 그대로 돌려준다. */
export const appendNoteOnce = (notes: ReadonlyArray<string>, text: string): string[] =>
  notes.some(n => n.trim() === text.trim()) ? [...notes] : [...notes, text];
