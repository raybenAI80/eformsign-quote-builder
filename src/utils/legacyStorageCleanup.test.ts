import { describe, it, expect, afterEach, vi } from 'vitest';
import { LEGACY_STORAGE_KEYS, removeLegacyStorageKeys } from './legacyStorageCleanup';
import { DATA_KEY } from '../constants';

describe('removeLegacyStorageKeys', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('지운 임시저장 버튼이 남긴 키를 지운다', () => {
    expect(LEGACY_STORAGE_KEYS).toContain('eformsign_quote_temp_save');
    localStorage.setItem('eformsign_quote_temp_save', JSON.stringify({ meta: { sealImage: 'data:image/png;base64,AAAA' } }));
    removeLegacyStorageKeys();
    expect(localStorage.getItem('eformsign_quote_temp_save')).toBeNull();
  });

  it('자동 저장 데이터와 다른 키는 건드리지 않는다', () => {
    localStorage.setItem(DATA_KEY, '{"meta":{},"items":[]}');
    localStorage.setItem('eq_saved_quotes', '[]');
    localStorage.setItem('eformsign_quote_temp_save', '{}');
    removeLegacyStorageKeys();
    expect(localStorage.getItem(DATA_KEY)).toBe('{"meta":{},"items":[]}');
    expect(localStorage.getItem('eq_saved_quotes')).toBe('[]');
  });

  it('키가 없어도, 여러 번 불러도 문제없다', () => {
    expect(() => {
      removeLegacyStorageKeys();
      removeLegacyStorageKeys();
    }).not.toThrow();
    expect(localStorage.length).toBe(0);
  });

  it('저장소가 막혀 있어도 예외를 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => removeLegacyStorageKeys()).not.toThrow();
    const throwing = { removeItem: () => { throw new Error('blocked'); } };
    expect(() => removeLegacyStorageKeys(throwing)).not.toThrow();
  });
});
