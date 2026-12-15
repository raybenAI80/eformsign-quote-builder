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
});
