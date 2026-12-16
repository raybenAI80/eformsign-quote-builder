/**
 * 출력물(미리보기·PDF) 한국어 줄바꿈 보조: 갈라지면 읽기 나쁜 묶음을 줄바꿈 금지(white-space:nowrap) 조각으로 나눈다.
 * - 이름 앞 법인 표기 「(주)·㈜·(유)·(재)·(사)」 등 + 다음 글자: 「(주)」만 윗줄에 혼자 남지 않게 한다.
 * - 짧은 괄호 묶음 「(3년 약정)」「(주)」 + 바로 앞 글자: 괄호 안에서 두 줄로 갈리지 않게 한다.
 * 법인 표기 뒤 이름 전체를 묶지 않고 첫 글자만 묶는다. 이름이 칸보다 길 때 넘치지 않고(줄바꿈 금지 구간이 짧다),
 * keep-all 이 이름 안을 이미 한 덩어리로 다루므로 결과는 「(주)+이름」 이 함께 넘어가는 것과 같다.
 * korean-linebreak 규칙 ③(숫자+단위·고유명 묶기).
 */
export interface TextPiece {
  text: string;
  nowrap: boolean;
}

// 법인 표기 뒤에 짧은 괄호 묶음이 바로 오면(「(주) (3년 약정)」「(주)(유)A」) 그 묶음 전체와 다음 한 글자까지 함께 묶는다.
// 예전에는 다음 「한 글자」만 묶어 괄호 여는 「(」에서 묶음이 끝나 괄호 안에서 갈라졌다(2026-12-15 적대적 검토).
const LEGAL_PREFIX = /^(\s*(?:\((?:주|유|재|사|합|자|학|의|社)\)|㈜|㈔|㈕|㈖)\s*)(\([^()\n]{1,12}\)[^\s(]?|\S)/u;
// 괄호 안 1~12자(괄호 중첩 없음) + 바로 앞 공백 아닌 한 글자
const SHORT_GROUP = /(\S?)\([^()\n]{1,12}\)/gu;

export const splitKeepTogether = (text: string): TextPiece[] => {
  if (!text) return [];
  const pieces: TextPiece[] = [];
  let rest = text;
  const head = LEGAL_PREFIX.exec(rest);
  if (head) {
    pieces.push({ text: head[0], nowrap: true });
    rest = rest.slice(head[0].length);
  }
  let last = 0;
  for (const m of rest.matchAll(SHORT_GROUP)) {
    const start = m.index ?? 0;
    if (start > last) pieces.push({ text: rest.slice(last, start), nowrap: false });
    pieces.push({ text: m[0], nowrap: true });
    last = start + m[0].length;
  }
  if (last < rest.length) pieces.push({ text: rest.slice(last), nowrap: false });
  // 맨 앞 법인 표기 조각 뒤에 붙은 묶음이 이어지면 그대로 둔다(둘 다 nowrap 이라 사이에서 꺾일 수는 있다)
  return pieces;
};
