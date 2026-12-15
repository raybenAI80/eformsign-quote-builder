// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  appendNoteOnce,
  optionalNotes,
  CUSTOM_NOTES_KEYS,
  LEGACY_CUSTOM_NOTES_KEY,
  builtInNotes,
  notesForType,
  readCustomNotes,
  sameNotes,
  writeCustomNotes,
} from './referenceNoteSets';
import { DEFAULT_REFERENCE_NOTES, ONPREM_REFERENCE_NOTES, PREPAID_REFERENCE_NOTES, SUBSCRIPTION_REFERENCE_NOTES } from '../constants';

describe('reference note defaults', () => {
  it('DEFAULT_REFERENCE_NOTES is the prepaid set; subscription has 9 lines', () => {
    expect(DEFAULT_REFERENCE_NOTES).toBe(PREPAID_REFERENCE_NOTES);
    expect(PREPAID_REFERENCE_NOTES).toHaveLength(8);
    expect(SUBSCRIPTION_REFERENCE_NOTES).toHaveLength(9);
    expect(SUBSCRIPTION_REFERENCE_NOTES[3]).toContain('1건당 600원');
    expect(SUBSCRIPTION_REFERENCE_NOTES.slice(5)).toEqual(PREPAID_REFERENCE_NOTES.slice(4));
    // 문장 끝은 모두 「~합니다.」로 통일했다(줄바꿈 문자 없음)
    expect([...PREPAID_REFERENCE_NOTES, ...SUBSCRIPTION_REFERENCE_NOTES].some(n => n.includes('\n'))).toBe(false);
    expect(SUBSCRIPTION_REFERENCE_NOTES[1]).toBe('청구일: 익월 1일에 청구하고, 7일에 등록된 카드로 결제합니다.');
  });
});

describe('custom note sets', () => {
  beforeEach(() => localStorage.clear());

  it('falls back to built-in when nothing is saved', () => {
    expect(readCustomNotes('prepaid')).toBeNull();
    expect(notesForType('subscription')).toEqual(builtInNotes('subscription'));
  });
  it('round-trips each type independently', () => {
    expect(writeCustomNotes('subscription', ['a', 'b'])).toBe(true);
    expect(readCustomNotes('subscription')).toEqual(['a', 'b']);
    expect(readCustomNotes('prepaid')).toBeNull();
  });
  it('reads the legacy key as the prepaid set only, without deleting it', () => {
    localStorage.setItem(LEGACY_CUSTOM_NOTES_KEY, JSON.stringify(['legacy']));
    expect(readCustomNotes('prepaid')).toEqual(['legacy']);
    expect(readCustomNotes('subscription')).toBeNull();
    expect(localStorage.getItem(LEGACY_CUSTOM_NOTES_KEY)).not.toBeNull();
    writeCustomNotes('prepaid', ['new']);
    expect(readCustomNotes('prepaid')).toEqual(['new']);
  });
  it('ignores broken or non-array values instead of throwing', () => {
    localStorage.setItem(CUSTOM_NOTES_KEYS.prepaid, '{not json');
    expect(readCustomNotes('prepaid')).toBeNull();
    localStorage.setItem(CUSTOM_NOTES_KEYS.prepaid, JSON.stringify({ a: 1 }));
    expect(readCustomNotes('prepaid')).toBeNull();
    localStorage.setItem(CUSTOM_NOTES_KEYS.prepaid, JSON.stringify([1, 2]));
    expect(readCustomNotes('prepaid')).toBeNull();
    localStorage.setItem(CUSTOM_NOTES_KEYS.prepaid, JSON.stringify([]));
    expect(notesForType('prepaid')).toEqual(builtInNotes('prepaid'));
  });
  it('sameNotes compares by value', () => {
    expect(sameNotes(['a'], ['a'])).toBe(true);
    expect(sameNotes(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('구축형 세트', () => {
  beforeEach(() => localStorage.clear());

  it('기본 문구는 구축형 정본, 사용자 기본값은 별도 키에 저장된다', () => {
    expect(builtInNotes('onprem')).toEqual([...ONPREM_REFERENCE_NOTES]);
    expect(notesForType('onprem')).toEqual([...ONPREM_REFERENCE_NOTES]);
    expect(writeCustomNotes('onprem', ['가상 구축형 문구'])).toBe(true);
    expect(localStorage.getItem(CUSTOM_NOTES_KEYS.onprem)).toBe(JSON.stringify(['가상 구축형 문구']));
    expect(readCustomNotes('onprem')).toEqual(['가상 구축형 문구']);
    expect(readCustomNotes('prepaid')).toBeNull();
  });

  it('옛 통합 키는 구축형 기본값으로 읽지 않는다', () => {
    localStorage.setItem(LEGACY_CUSTOM_NOTES_KEY, JSON.stringify(['옛 문구']));
    expect(readCustomNotes('onprem')).toBeNull();
  });
});

describe('덧붙이는 문구(구축형 가견적)', () => {
  it('구축형에만 가견적 문구가 있고, 합니다체로 끝난다', () => {
    const onprem = optionalNotes('onprem');
    expect(onprem.map(o => o.id)).toEqual(['estimate', 'budget']);
    expect(onprem[0].text).toContain('가견적');
    expect(onprem[0].text.trim().endsWith('니다.')).toBe(true);
    expect(onprem[0].text).not.toContain('!');
    expect(optionalNotes('prepaid')).toEqual([]);
  });
  it('끝에 한 번만 덧붙인다', () => {
    const t = optionalNotes('onprem')[0].text;
    const once = appendNoteOnce(['가', ''], t);
    expect(once).toEqual(['가', '', t]);
    expect(appendNoteOnce(once, t)).toEqual(once);
  });
  it('예산 수립용 문구: 합니다체, 기관명 자리표시자 없음, 기본 세트에 없음', () => {
    const budget = optionalNotes('onprem').find(o => o.id === 'budget');
    expect(budget?.text).toContain('차년도');
    expect(budget?.text.trim().endsWith('니다.')).toBe(true);
    expect(budget?.text).not.toMatch(/\{[^}]+\}/);
    expect(builtInNotes('onprem').some(n => n.includes('차년도'))).toBe(false);
  });
  it('기본 구축형 세트에는 가견적 문구가 없다', () => {
    expect(builtInNotes('onprem').some(n => n.includes('가견적'))).toBe(false);
  });
});
