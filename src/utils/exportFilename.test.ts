import { describe, it, expect } from 'vitest';
import { sanitizeExportFilename } from './exportFilename';

describe('sanitizeExportFilename', () => {
  it('괄호를 지우고 밑줄이 겹치지 않게 한다', () => {
    expect(sanitizeExportFilename('견적서_(주)포시에스_20261215', 'pdf')).toBe('견적서_주포시에스_20261215.pdf');
    expect(sanitizeExportFilename('견적서_포시에스(주)_20261215', 'png')).toBe('견적서_포시에스주_20261215.png');
  });
  it('금지 글자는 밑줄 하나로, 앞뒤 밑줄은 지운다', () => {
    expect(sanitizeExportFilename('a/b:c*?d', 'pdf')).toBe('a_b_c_d.pdf');
    expect(sanitizeExportFilename('__x__', 'pdf')).toBe('x.pdf');
    expect(sanitizeExportFilename('()', 'pdf')).toBe('견적서.pdf');
  });
  it('제어 문자·방향 제어 문자를 지운다(줄바꿈 포함)', () => {
    expect(sanitizeExportFilename('견적서\n포시에스\t2026', 'pdf')).toBe('견적서_포시에스_2026.pdf');
    expect(sanitizeExportFilename('a\u0000b\u007fc', 'pdf')).toBe('a_b_c.pdf');
    expect(sanitizeExportFilename('견적\u202Efdp.exe', 'pdf')).toBe('견적_fdp.exe.pdf');
    expect(sanitizeExportFilename('x\u2066y\u2069', 'png')).toBe('x_y.png');
  });
  it('Windows 예약 이름은 앞에 밑줄', () => {
    expect(sanitizeExportFilename('CON', 'pdf')).toBe('_CON.pdf');
    expect(sanitizeExportFilename('nul', 'png')).toBe('_nul.png');
    expect(sanitizeExportFilename('com1.txt', 'pdf')).toBe('_com1.txt.pdf');
    expect(sanitizeExportFilename('Lpt9', 'pdf')).toBe('_Lpt9.pdf');
    expect(sanitizeExportFilename('CONTRACT', 'pdf')).toBe('CONTRACT.pdf');
    expect(sanitizeExportFilename('COM10', 'pdf')).toBe('COM10.pdf');
  });
  it('확장자 포함 200자 안으로 자르고 서로게이트 쌍을 가르지 않는다', () => {
    const long = sanitizeExportFilename('가'.repeat(500), 'pdf');
    expect([...long].length).toBeLessThanOrEqual(200);
    expect(long.endsWith('.pdf')).toBe(true);
    const emoji = sanitizeExportFilename('😀'.repeat(300), 'png');
    expect([...emoji].length).toBeLessThanOrEqual(200);
    expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/u.test(emoji.normalize())).toBe(false);
    expect(emoji.replace(/\.png$/, '')).toMatch(/^(😀)+$/u);
  });
  it('끝의 점·공백을 지운다', () => {
    expect(sanitizeExportFilename('견적서. . ', 'pdf')).toBe('견적서.pdf');
    expect(sanitizeExportFilename('...', 'pdf')).toBe('견적서.pdf');
  });
});
