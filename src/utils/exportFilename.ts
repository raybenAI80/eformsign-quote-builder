/**
 * PDF·PNG 파일 이름 정리(PNG·PDF·병합 PDF 저장이 모두 이 함수를 쓴다).
 * - 괄호는 지운다(「(주)」→「주」).
 * - 파일 이름에 쓸 수 없는 글자 / \ : * ? " < > |, 제어 문자(줄바꿈 포함 0x00~0x1F, 0x7F),
 *   방향 제어 문자(U+202A~202E, U+2066~2069 — 확장자를 거꾸로 보이게 하는 데 쓰인다)는 밑줄로 바꾼다.
 * - 생긴 밑줄·공백 덩어리는 밑줄 하나로 줄이고, 앞뒤 밑줄·공백과 끝의 점을 지운다(Windows 는 끝의 점·공백을 버린다).
 * - 이름이 Windows 예약 이름(CON·PRN·AUX·NUL·COM1~9·LPT1~9, 대소문자 무시, 뒤에 .x 가 붙어도)이면 앞에 밑줄을 붙인다.
 * - 확장자 포함 MAX_FILENAME_CHARS 글자 안으로 자른다(글자 단위라 서로게이트 쌍을 가르지 않는다).
 * 예: 「견적서_(주)포시에스_20261215」 → 「견적서_주포시에스_20261215.pdf」.
 */
// Windows 경로 한 칸은 255 UTF-16 단위까지다. 내려받기 폴더 경로·브라우저가 붙이는 「 (1)」 여유를 두고 200자로 자른다
const MAX_FILENAME_CHARS = 200;
// eslint-disable-next-line no-control-regex
const UNSAFE_CHARS = /[/\\:*?"<>|\u0000-\u001f\u007f‪-‮⁦-⁩]/g;
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

const trimEdges = (s: string): string => s.replace(/^[_\s]+/, '').replace(/[_\s.]+$/, '');

export const sanitizeExportFilename = (name: string, ext: 'pdf' | 'png'): string => {
  let base = trimEdges(
    name
      .replace(/[()]/g, '')
      .replace(UNSAFE_CHARS, '_')
      .replace(/_{2,}/g, '_')
  );
  if (WINDOWS_RESERVED.test(base)) base = `_${base}`;
  const room = MAX_FILENAME_CHARS - (ext.length + 1);
  const chars = [...base];
  if (chars.length > room) base = trimEdges(chars.slice(0, room).join(''));
  return `${base || '견적서'}.${ext}`;
};
