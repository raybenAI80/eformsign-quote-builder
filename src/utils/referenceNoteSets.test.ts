// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  alignNotesWithBranding,
  isPristineNoteSet,
  noteSetTypeFor,
  withBrandingNotes,
  appendNoteOnce,
  optionalNotes,
  CUSTOM_NOTES_KEYS,
  LEGACY_CUSTOM_NOTES_KEY,
  builtInNotes,
  notesForType,
  readCustomNotes,
  migrateLegacyOnpremNotes,
  sameNotes,
  writeCustomNotes,
} from './referenceNoteSets';
import type { QuoteMeta } from '../types';
import {
  DEFAULT_REFERENCE_NOTES,
  ONPREM_LEGACY_MAINTENANCE_NOTE,
  ONPREM_MAINTENANCE_NOTE,
  ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED,
  ONPREM_REFERENCE_NOTES,
  ONPREM_UPDATE_INCLUDED_RATE,
  PREPAID_REFERENCE_NOTES,
  SUBSCRIPTION_REFERENCE_NOTES,
} from '../constants';
import { buildOnpremNoteVars } from './onpremQuote';
import { renderReferenceNote } from './referenceNotes';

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

// ---- 견적서 종류와 참고사항 세트 맞추기 (2026-12-15 사용자 보고: 품목 없는 구축형 견적 하단에 SaaS 문구 8줄) ----

/** 구축형 참고사항에 있으면 안 되는 SaaS 전용 문장 (사용자 보고 8줄을 모두 잡는다) */
const SAAS_ONLY = /문서 사용기한|문서 소진|클라우드 서비스 업데이트|Trial|이용약관|계약기간|전자계약 서비스 eformsign 도입|청구일|이월되지 않/;
const ONPREM_ONLY = /On-premise|End-User|유지보수|\{프로젝트명\}/;
const m = (brandingMode: QuoteMeta['brandingMode'], referenceNotes: string[], customerName = ''): Pick<QuoteMeta, 'brandingMode' | 'referenceNotes' | 'customerName'> => ({
  brandingMode,
  referenceNotes,
  customerName,
});

describe('noteSetTypeFor', () => {
  it('구축형은 품목과 상관없이 구축형, SaaS 는 구독형 품목뿐일 때만 구독형', () => {
    expect(noteSetTypeFor('onprem', [])).toBe('onprem');
    expect(noteSetTypeFor('onprem', [{ category: '문서 충전' }])).toBe('onprem');
    expect(noteSetTypeFor('default', [])).toBe('prepaid');
    expect(noteSetTypeFor('public', [{ category: '구독형' }])).toBe('subscription');
    expect(noteSetTypeFor('default', [{ category: '구독형' }, { category: '문서 충전' }])).toBe('prepaid');
    // SaaS 견적서에 남은 구축형 품목은 보지 않는다
    expect(noteSetTypeFor('default', [{ category: '구축형' }])).toBe('prepaid');
  });
});

describe('alignNotesWithBranding', () => {
  beforeEach(() => localStorage.clear());

  it('구축형인데 고치지 않은 충전형·구독형 문구면 구축형 세트로 바꾼다(SaaS 문장 0줄)', () => {
    for (const set of [PREPAID_REFERENCE_NOTES, SUBSCRIPTION_REFERENCE_NOTES]) {
      const next = alignNotesWithBranding(m('onprem', [...set]), []);
      expect(next).toEqual([...ONPREM_REFERENCE_NOTES]);
      expect(next!.filter(n => SAAS_ONLY.test(n))).toEqual([]);
    }
  });

  it('고객사명이 박힌 옛 첫 문구·구 표기 자리표시자도 고치지 않은 문구로 본다', () => {
    const baked = [PREPAID_REFERENCE_NOTES[0].replace('{고객사명}', '(주)가상상사'), ...PREPAID_REFERENCE_NOTES.slice(1)];
    expect(alignNotesWithBranding(m('onprem', baked, '(주)가상상사'), [])).toEqual([...ONPREM_REFERENCE_NOTES]);
    const legacy = [PREPAID_REFERENCE_NOTES[0].replace('{고객사명}', '{customerName}'), ...PREPAID_REFERENCE_NOTES.slice(1)];
    expect(alignNotesWithBranding(m('onprem', legacy), [])).toEqual([...ONPREM_REFERENCE_NOTES]);
  });

  it('사용자가 저장한 구축형 기본값이 있으면 그것을 쓴다', () => {
    const custom = ['가상 구축형 문구'];
    writeCustomNotes('onprem', custom);
    expect(alignNotesWithBranding(m('onprem', [...PREPAID_REFERENCE_NOTES]), [])).toEqual(custom);
  });

  it('사용자가 저장한 충전형 기본값 그대로여도 고치지 않은 문구로 본다', () => {
    const customPrepaid = ['가상 충전형 문구', '기타 사항은 www.eformsign.com 이용약관에 따릅니다.'];
    writeCustomNotes('prepaid', customPrepaid);
    expect(isPristineNoteSet(customPrepaid, 'prepaid')).toBe(true);
    expect(alignNotesWithBranding(m('onprem', customPrepaid), [])).toEqual([...ONPREM_REFERENCE_NOTES]);
  });

  it('손으로 고친 문구는 바꾸지 않는다(경고만)', () => {
    const edited = [...PREPAID_REFERENCE_NOTES];
    edited[1] = '계약기간: 계약 시작일로부터 2년입니다.';
    expect(alignNotesWithBranding(m('onprem', edited), [])).toBeNull();
  });

  it('구축형에서 벗어나면 고치지 않은 구축형 문구를 그 견적의 SaaS 세트로 바꾼다', () => {
    expect(alignNotesWithBranding(m('default', [...ONPREM_REFERENCE_NOTES]), [])).toEqual([...PREPAID_REFERENCE_NOTES]);
    expect(alignNotesWithBranding(m('public', [...ONPREM_REFERENCE_NOTES]), [{ category: '구독형' }])).toEqual([
      ...SUBSCRIPTION_REFERENCE_NOTES,
    ]);
    const next = alignNotesWithBranding(m('ai', [...ONPREM_REFERENCE_NOTES]), [{ category: '구축형' }]);
    expect(next!.filter(n => ONPREM_ONLY.test(n))).toEqual([]);
  });

  it('이미 맞는 세트, 빈 참고사항, 충전형↔구독형은 건드리지 않는다', () => {
    expect(alignNotesWithBranding(m('onprem', [...ONPREM_REFERENCE_NOTES]), [])).toBeNull();
    expect(alignNotesWithBranding(m('default', [...PREPAID_REFERENCE_NOTES]), [])).toBeNull();
    expect(alignNotesWithBranding(m('default', [...SUBSCRIPTION_REFERENCE_NOTES]), [{ category: '문서 충전' }])).toBeNull();
    expect(alignNotesWithBranding(m('onprem', []), [])).toBeNull();
  });

  it('withBrandingNotes 는 바꿀 것이 없으면 같은 객체를 돌려준다', () => {
    const same = m('onprem', [...ONPREM_REFERENCE_NOTES]);
    expect(withBrandingNotes(same, [])).toBe(same);
    expect(withBrandingNotes(m('onprem', [...PREPAID_REFERENCE_NOTES]), []).referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES]);
  });
});

describe('migrateLegacyOnpremNotes (2026-12-15 유지보수 문구 교체)', () => {
  beforeEach(() => localStorage.clear());
  it('옛 기본 문구와 글자 그대로 같은 줄만 바꾼다', () => {
    expect(migrateLegacyOnpremNotes(['가상 1', ONPREM_LEGACY_MAINTENANCE_NOTE])).toEqual(['가상 1', ONPREM_MAINTENANCE_NOTE]);
    const same = ['가상 1', `${ONPREM_LEGACY_MAINTENANCE_NOTE} `];
    expect(migrateLegacyOnpremNotes(same)).toBe(same);
  });
  it('사용자 구축형 기본값(localStorage)에 든 옛 문구도 읽을 때 바꾼다', () => {
    localStorage.setItem(CUSTOM_NOTES_KEYS.onprem, JSON.stringify(['가상 1', ONPREM_LEGACY_MAINTENANCE_NOTE]));
    expect(readCustomNotes('onprem')).toEqual(['가상 1', ONPREM_MAINTENANCE_NOTE]);
  });
  // 병합 PDF·기록 미리보기는 저장 meta 를 withBrandingNotes 에만 통과시킨다. 그 한 곳에서 옛 줄이 바뀌어야 한다(2026-12-15 재현 결함).
  const legacySet = ONPREM_REFERENCE_NOTES.map(n => (n === ONPREM_MAINTENANCE_NOTE ? ONPREM_LEGACY_MAINTENANCE_NOTE : n));
  it('withBrandingNotes(병합 PDF·기록 미리보기 경로)도 옛 줄을 새 줄로 바꾸고, 20% 에서는 20% 문장으로 그려진다', () => {
    const out = withBrandingNotes(m('onprem', legacySet, '(주)가상상사'), []);
    expect(out.referenceNotes).toEqual([...ONPREM_REFERENCE_NOTES]);
    expect(out.referenceNotes).not.toContain(ONPREM_LEGACY_MAINTENANCE_NOTE);
    const vars = buildOnpremNoteVars({ maintenanceRate: ONPREM_UPDATE_INCLUDED_RATE }, 100000000);
    const line = renderReferenceNote(out.referenceNotes![3], '(주)가상상사', vars);
    expect(line).toBe(ONPREM_MAINTENANCE_NOTE_UPDATE_INCLUDED);
    expect(out.referenceNotes!.map(n => renderReferenceNote(n, '(주)가상상사', vars)).join('\n')).not.toContain('연간');
  });
  it('옛 줄 말고 다른 줄을 고친 구축형 문구도 옛 줄만 바꾸고 고친 줄은 둔다', () => {
    const edited = [...legacySet];
    edited[4] = '가상 고친 문구';
    expect(alignNotesWithBranding(m('onprem', edited), [])).toEqual(edited.map(n => (n === ONPREM_LEGACY_MAINTENANCE_NOTE ? ONPREM_MAINTENANCE_NOTE : n)));
  });
  it('SaaS 견적에 옛 구축형 기본 세트가 있으면 SaaS 세트로 바꾼다', () => {
    expect(alignNotesWithBranding(m('ai', legacySet), [])).toEqual([...PREPAID_REFERENCE_NOTES]);
    expect(alignNotesWithBranding(m('default', legacySet), [{ category: '구독형' }])).toEqual([...SUBSCRIPTION_REFERENCE_NOTES]);
  });
  it('옛 줄이 없고 바꿀 것도 없으면 여전히 같은 객체(null)를 돌려준다', () => {
    const same = m('onprem', [...ONPREM_REFERENCE_NOTES]);
    expect(alignNotesWithBranding(same, [])).toBeNull();
    expect(withBrandingNotes(same, [])).toBe(same);
  });
  it('기본 세트에는 새 문구가 들어 있고 옛 문구는 없다', () => {
    expect(ONPREM_REFERENCE_NOTES).toContain(ONPREM_MAINTENANCE_NOTE);
    expect(ONPREM_REFERENCE_NOTES).not.toContain(ONPREM_LEGACY_MAINTENANCE_NOTE);
  });
});
