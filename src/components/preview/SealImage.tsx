import React, { useEffect, useState } from 'react';
import { fitSealBox, type Size } from '../../utils/sealImage';

/** 같은 이미지를 여러 곳(화면·PDF 캡처용·쪽 미리보기·편집기)에서 그리므로 원래 크기를 src 별로 기억한다 */
const naturalSizes = new Map<string, Size>();

/**
 * 직인 이미지. boxHeight(= meta.sealSize) 높이 상자에 원래 비율대로 넣는다(가로 최대 높이의 2.5배).
 * 너비·높이를 직접 계산해 넣는다 — html2canvas 는 object-fit 을 그리지 않아 상자 비율이 다르면 PDF 에서 찌그러진다.
 */
export const SealImage: React.FC<{
  src: string;
  boxHeight: number;
  className?: string;
  alt?: string;
  style?: React.CSSProperties;
}> = ({ src, boxHeight, className, alt = '직인', style }) => {
  const [natural, setNatural] = useState<Size | null>(() => naturalSizes.get(src) ?? null);
  useEffect(() => {
    const known = naturalSizes.get(src);
    if (known) { setNatural(known); return; }
    setNatural(null);
    let alive = true;
    const img = new Image();
    img.onload = () => {
      const s = { width: img.naturalWidth, height: img.naturalHeight };
      naturalSizes.set(src, s);
      if (alive) setNatural(s);
    };
    img.src = src;
    return () => { alive = false; };
  }, [src]);
  const box = fitSealBox(natural, boxHeight);
  return (
    <img
      className={className}
      src={src}
      alt={alt}
      data-seal-w={box.width}
      data-seal-h={box.height}
      style={{ ...style, width: `${box.width}px`, height: `${box.height}px`, objectFit: 'contain' }}
    />
  );
};
