/**
 * 알림 문구용 목적격 조사 「을/를」.
 * 마지막 글자가 한글이면 받침으로, 숫자면 한국어 읽기(0 영·1 일·3 삼·6 육·7 칠·8 팔은 받침 있음)로 고른다.
 * 영문·기호는 읽는 소리를 알 수 없으므로 조사를 붙이지 않는 문장으로 바꾼다(「구독형 Business 항목을」). 「을(를)」처럼 둘 다 적지 않는다.
 * 닫는 괄호·낫표·따옴표·마침표·공백은 건너뛰고 그 앞 글자를 본다(예: 「품목 「추가 문서」」 → 「서」).
 */

export type ObjectParticle = '을' | '를';

// 마지막 글자를 볼 때 건너뛰는 닫는 기호와 공백
const SKIPPED_TRAILING = /[\s)\]」』"'”’.,]/u;

// 숫자 끝소리 받침 여부. 10·100·1000 은 마지막 글자가 0 이고 십·백·천·만 모두 받침이 있어 0 과 같이 「을」.
const DIGIT_HAS_FINAL: Record<string, boolean> = {
  '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false,
};

/** 마지막 글자가 한글이나 숫자면 「을」·「를」, 아니면(영문·기호) null */
export const objectParticleOf = (word: string): ObjectParticle | null => {
  const chars = [...word.trim()];
  for (let i = chars.length - 1; i >= 0; i--) {
    const ch = chars[i];
    if (SKIPPED_TRAILING.test(ch)) continue;
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0 ? '을' : '를';
    if (ch in DIGIT_HAS_FINAL) return DIGIT_HAS_FINAL[ch] ? '을' : '를';
    return null;
  }
  return null;
};

/**
 * word 뒤에 「을」·「를」을 붙인다. 마지막 글자가 한글이 아니면 「word 항목을」처럼
 * 받침을 아는 이름(fallbackNoun)을 덧붙여 조사를 고른다.
 */
export const withObjectParticle = (word: string, fallbackNoun = '항목'): string => {
  const p = objectParticleOf(word);
  if (p) return `${word}${p}`;
  return `${word} ${fallbackNoun}${objectParticleOf(fallbackNoun) ?? '을'}`;
};
