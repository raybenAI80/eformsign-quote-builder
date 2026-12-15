import { describe, it, expect } from 'vitest';
import { checkSealFile, fitSealBox, opaqueBounds, scaleToLongSide, whiteToTransparent } from './sealImage';

describe('fitSealBox', () => {
  it('정사각 이미지는 상자 높이 = 너비', () => {
    expect(fitSealBox({ width: 300, height: 300 }, 48)).toEqual({ width: 48, height: 48 });
  });
  it('가로 2:1 은 높이를 지키고 너비가 두 배', () => {
    expect(fitSealBox({ width: 400, height: 200 }, 48)).toEqual({ width: 96, height: 48 });
  });
  it('아주 긴 가로 이미지는 최대 너비(높이 2.5배)에 맞추고 높이를 줄여 비율을 지킨다', () => {
    expect(fitSealBox({ width: 500, height: 100 }, 40)).toEqual({ width: 100, height: 20 });
  });
  it('세로로 긴 이미지는 높이를 지키고 너비가 좁다', () => {
    expect(fitSealBox({ width: 100, height: 200 }, 48)).toEqual({ width: 24, height: 48 });
  });
  it('크기를 모르면(옛 저장본 로딩 전) 정사각 상자', () => {
    expect(fitSealBox(null, 48)).toEqual({ width: 48, height: 48 });
  });
});

describe('scaleToLongSide', () => {
  it('4000px 사진은 긴 변 512 로 줄인다', () => {
    expect(scaleToLongSide({ width: 4000, height: 3000 })).toEqual({ width: 512, height: 384 });
  });
  it('작은 이미지는 키우지 않는다', () => {
    expect(scaleToLongSide({ width: 120, height: 80 })).toEqual({ width: 120, height: 80 });
  });
});

const px = (...rgba: number[][]) => new Uint8ClampedArray(rgba.flat());

describe('whiteToTransparent', () => {
  it('흰색은 투명, 빨간 인주는 그대로, 경계 회색은 반투명', () => {
    const d = px([255, 255, 255, 255], [198, 40, 40, 255], [225, 225, 225, 255], [60, 60, 60, 255]);
    expect(whiteToTransparent(d)).toBe(2);
    expect(d[3]).toBe(0);
    expect(d[7]).toBe(255);
    expect(d[11]).toBeGreaterThan(0);
    expect(d[11]).toBeLessThan(255);
    expect(d[15]).toBe(255);
  });
  it('연한 분홍(채도 있음)은 지우지 않는다', () => {
    const d = px([250, 200, 200, 255]);
    expect(whiteToTransparent(d)).toBe(0);
  });
});

describe('opaqueBounds', () => {
  it('바깥 투명 여백을 뺀 사각형', () => {
    // 4x3, 불투명 픽셀은 (1,1),(2,1)
    const d = new Uint8ClampedArray(4 * 3 * 4);
    d[(1 * 4 + 1) * 4 + 3] = 255;
    d[(1 * 4 + 2) * 4 + 3] = 255;
    expect(opaqueBounds(d, 4, 3)).toEqual({ x: 1, y: 1, width: 2, height: 1 });
  });
  it('전부 투명이면 null', () => {
    expect(opaqueBounds(new Uint8ClampedArray(16), 2, 2)).toBeNull();
  });
});

describe('checkSealFile', () => {
  it('PNG·JPG·WebP 만, 10MB 이하', () => {
    expect(checkSealFile({ type: 'image/png', size: 1000 })).toBeNull();
    expect(checkSealFile({ type: 'image/webp', size: 1000 })).toBeNull();
    expect(checkSealFile({ type: 'image/svg+xml', size: 1000 })).toBe('직인 이미지는 PNG·JPG·WebP 파일만 올릴 수 있습니다.');
    expect(checkSealFile({ type: 'image/jpeg', size: 11 * 1024 * 1024 })).toMatch(/10MB 이하/);
  });
});
