// Reference-note customer placeholder handling.
// Notes are stored with a placeholder and substituted only at render time, so the
// stored text must never contain the substituted customer name.

/** Canonical placeholder shown in the editor and stored in notes. */
export const CUSTOMER_NAME_PLACEHOLDER = '{고객사명}';
/** Fallback text when the customer name is empty. */
export const CUSTOMER_NAME_FALLBACK = '고객사';

// Both legacy (`{customerName}`) and Korean (`{고객사명}`) spellings are accepted.
const PLACEHOLDER_RE = /\{customerName\}|\{고객사명\}/g;

/**
 * 구축형 참고사항 자리표시자. 저장 문구에는 자리표시자를 그대로 두고 렌더 때만 값으로 바꾼다.
 * 값은 utils/onpremQuote.ts 의 buildOnpremNoteVars 가 meta·계산 결과에서 만든다.
 */
export const ONPREM_NOTE_PLACEHOLDERS = {
  projectName: '{프로젝트명}',
  freeMaintenance: '{무상유지보수기간}',
  maintenanceRate: '{유지보수요율}',
  annualMaintenance: '{연간유지보수비}',
} as const;

type OnpremNoteKey = keyof typeof ONPREM_NOTE_PLACEHOLDERS;
const ONPREM_NOTE_KEYS = ['projectName', 'freeMaintenance', 'maintenanceRate', 'annualMaintenance'] as const satisfies readonly OnpremNoteKey[];

export type ReferenceNoteVars = Partial<Record<OnpremNoteKey, string>> & {
  /**
   * 줄 전체 바꾸기. 저장 문구가 from 과 글자 그대로 같을 때만 to 로 바꾼 뒤 자리표시자를 바꾼다.
   * 구축형 요율 20% 에서 유지보수 기본 문구를 앞뒤가 맞는 문장으로 보일 때 쓴다(buildOnpremNoteVars). 사용자가 고친 문구는 같지 않으므로 그대로다.
   */
  readonly wholeNote?: { readonly from: string; readonly to: string };
};

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replace every placeholder occurrence with the customer name (or fallback).
 * vars 가 있으면 구축형 자리표시자도 모두(g) 바꾼다. 값이 없는 자리표시자는 그대로 둔다.
 * 자리표시자 치환은 이 함수 한 곳에서만 한다(미리보기·편집기 미리보기가 같이 쓴다).
 */
export const renderReferenceNote = (note: string, customerName?: string | null, vars?: ReferenceNoteVars): string => {
  const name = customerName?.trim() ? customerName : CUSTOMER_NAME_FALLBACK;
  const source = vars?.wholeNote && note === vars.wholeNote.from ? vars.wholeNote.to : note;
  let out = source.replace(PLACEHOLDER_RE, () => name);
  if (vars) {
    for (const key of ONPREM_NOTE_KEYS) {
      const value = vars[key];
      if (value === undefined) continue;
      out = out.replace(new RegExp(escapeRegExp(ONPREM_NOTE_PLACEHOLDERS[key]), 'g'), () => value);
    }
  }
  return out;
};

/** 구축형 자리표시자가 하나라도 들어 있는가 (편집기에서 렌더 결과를 보여 줄지 정한다) */
export const hasOnpremPlaceholder = (note: string): boolean =>
  Object.values(ONPREM_NOTE_PLACEHOLDERS).some(p => note.includes(p));

/** Editor-facing form: unify legacy `{customerName}` into the Korean placeholder. */
export const toEditableReferenceNote = (note: string): string =>
  note.replace(PLACEHOLDER_RE, CUSTOMER_NAME_PLACEHOLDER);

export const hasCustomerPlaceholder = (note: string): boolean => {
  PLACEHOLDER_RE.lastIndex = 0;
  const found = PLACEHOLDER_RE.test(note);
  PLACEHOLDER_RE.lastIndex = 0;
  return found;
};

// Default first note whose placeholder was lost by the old editor (it stored the
// substituted text). Group 1 = the baked-in customer text.
const LOST_PLACEHOLDER_NOTE_RE = /^(본 견적은 『)(.+?)(의 전자계약 (?:서비스|플랫폼) eformsign 도입』)/;

/**
 * Restore the customer placeholder in notes saved by the old editor.
 * Only the default first-note pattern is touched, and only when the baked-in text is
 * the fallback ('고객사') or equals the quote's own customer name — any other company
 * name is left as the user typed it.
 */
export const restoreCustomerPlaceholder = (note: string, customerName?: string | null): string => {
  if (hasCustomerPlaceholder(note)) return note;
  const m = LOST_PLACEHOLDER_NOTE_RE.exec(note);
  if (!m) return note;
  const baked = m[2];
  const name = customerName?.trim() ?? '';
  if (baked !== CUSTOMER_NAME_FALLBACK && !(name && baked === name)) return note;
  return note.replace(LOST_PLACEHOLDER_NOTE_RE, `$1${CUSTOMER_NAME_PLACEHOLDER}$3`);
};

export const restoreCustomerPlaceholders = (
  notes: string[] | undefined,
  customerName?: string | null
): string[] | undefined => {
  if (!notes) return notes;
  let changed = false;
  const next = notes.map(n => {
    const r = restoreCustomerPlaceholder(n, customerName);
    if (r !== n) changed = true;
    return r;
  });
  return changed ? next : notes;
};
