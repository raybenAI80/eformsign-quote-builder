// Per-plan-type reference-note sets (충전형·구독형·구축형): built-in text and the user's saved custom set (browser localStorage).
import {
  ONPREM_LEGACY_MAINTENANCE_NOTE,
  ONPREM_MAINTENANCE_NOTE,
  ONPREM_OPTIONAL_NOTES,
  ONPREM_REFERENCE_NOTES,
  PREPAID_REFERENCE_NOTES,
  SUBSCRIPTION_REFERENCE_NOTES,
} from '../constants';
import type { QuoteItem, QuoteMeta } from '../types';
import { presentPlanTypes } from './planType';
import { restoreCustomerPlaceholders, toEditableReferenceNote } from './referenceNotes';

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

/**
 * PR #29(2026-12-15)의 유지보수 기본 문구와 글자 그대로 같은 줄만 지금 기본 문구로 바꾼다. 고친 문구는 그대로 둔다.
 * 바꿀 줄이 없으면 같은 배열을 돌려준다.
 */
export const migrateLegacyOnpremNotes = (notes: string[]): string[] =>
  notes.includes(ONPREM_LEGACY_MAINTENANCE_NOTE)
    ? notes.map(n => (n === ONPREM_LEGACY_MAINTENANCE_NOTE ? ONPREM_MAINTENANCE_NOTE : n))
    : notes;

/** The saved custom set for a type, or null when none (or the stored value is broken). */
export const readCustomNotes = (type: NoteSetType): string[] | null => {
  const own = readKey(CUSTOM_NOTES_KEYS[type]);
  if (own) return type === 'onprem' ? migrateLegacyOnpremNotes(own) : own;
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

// ---- 견적서 종류(brandingMode)와 참고사항 세트 맞추기 (2026-12-15 사용자 보고: 품목 없는 구축형 견적 하단에 SaaS 문구 8줄) ----

type ItemsForNotes = ReadonlyArray<Pick<QuoteItem, 'category'>> | undefined;

/**
 * 견적서에 맞는 참고사항 세트. 구축형인지는 견적서 종류(brandingMode)가 정한다(출력이 그것으로 정해진다).
 * SaaS 견적서 안에서는 품목이 구독형뿐이면 구독형, 그 밖(충전형·혼합·품목 없음)은 충전형(새 견적 기본값과 같다).
 */
export const noteSetTypeFor = (brandingMode: QuoteMeta['brandingMode'] | undefined, items?: ItemsForNotes): NoteSetType => {
  if (brandingMode === 'onprem') return 'onprem';
  const saas = presentPlanTypes(items).filter(t => t !== 'onprem');
  return saas.length === 1 && saas[0] === 'subscription' ? 'subscription' : 'prepaid';
};

/** 사용자가 고치지 않은 그 유형의 문구 그대로인가(내장 세트 또는 그 유형의 사용자 기본값). 자리표시자 표기 차이는 무시한다. */
export const isPristineNoteSet = (notes: ReadonlyArray<string>, type: NoteSetType): boolean => {
  const editable = notes.map(n => toEditableReferenceNote(String(n ?? '')));
  return [readCustomNotes(type), builtInNotes(type)].some(set => set !== null && sameNotes(editable, set.map(toEditableReferenceNote)));
};

/**
 * 견적서 종류와 참고사항이 어긋날 때 바꿀 문구. 바꿀 것이 없으면 null.
 * - 구축형인데 고치지 않은 충전형·구독형 문구 그대로면 → 구축형 세트(사용자 구축형 기본값이 있으면 그것)
 * - 구축형이 아닌데 고치지 않은 구축형 문구 그대로면 → 그 견적의 SaaS 세트
 * - 사용자가 고친 문구는 바꾸지 않는다. 기존 요금제 규칙(findMismatchedNotes)처럼 편집기 경고로만 알린다.
 * 충전형↔구독형은 자동으로 바꾸지 않는다(기존 규칙 그대로 경고만).
 * - PR #29 의 옛 유지보수 기본 문구(ONPREM_LEGACY_MAINTENANCE_NOTE)는 판정 전에 지금 문구로 바꾼다. 저장 견적이 화면·PDF 로 가는
 *   모든 경로(앱 로드 복원·불러오기·병합 PDF·기록 미리보기·종류 전환)가 이 함수를 지나므로 여기 한 곳에서 한다(2026-12-15).
 *   옛 문구에는 고객사명이 없어 고객사명이 박힌 줄과 겹치지 않는다.
 */
export const alignNotesWithBranding = (
  meta: Pick<QuoteMeta, 'brandingMode' | 'referenceNotes' | 'customerName'>,
  items?: ItemsForNotes
): string[] | null => {
  const notes = meta.referenceNotes ?? [];
  if (notes.length === 0) return null;
  const migrated = migrateLegacyOnpremNotes(notes);
  const target = noteSetTypeFor(meta.brandingMode, items);
  const restored = restoreCustomerPlaceholders([...migrated], meta.customerName) ?? [...migrated];
  const others: readonly NoteSetType[] = target === 'onprem' ? ['prepaid', 'subscription'] : ['onprem'];
  if (others.some(t => isPristineNoteSet(restored, t))) {
    const next = notesForType(target);
    if (!sameNotes(next, notes)) return next;
  }
  return migrated === notes ? null : migrated;
};

/** alignNotesWithBranding 를 meta 에 적용한다. 바꿀 것이 없으면 같은 객체를 돌려준다. */
export const withBrandingNotes = <M extends Pick<QuoteMeta, 'brandingMode' | 'referenceNotes' | 'customerName'>>(
  meta: M,
  items?: ItemsForNotes
): M => {
  const next = alignNotesWithBranding(meta, items);
  return next ? { ...meta, referenceNotes: next } : meta;
};
