/**
 * 직인 이미지 처리(2026-12-15 사용자 지시 「업로드할 도장 사이즈에 대응해줘」).
 * 올리는 이미지는 크기·비율·여백이 제각각이다(정사각 원형, 가로로 긴 사각, 큰 사진, 흰 배경 JPG).
 * - 표시: `meta.sealSize` 는 「직인 상자 높이(px)」다. 가로는 이미지 비율대로, 최대 높이의 SEAL_MAX_WIDTH_RATIO 배.
 *   html2canvas 는 object-fit 을 그리지 않으므로 너비·높이를 비율에 맞춰 직접 계산해 넣는다(찌그러짐 방지).
 * - 업로드: 브라우저 안에서만 처리한다. 긴 변을 SEAL_MAX_LONG_SIDE 로 줄이고, 흰 배경을 투명하게(선택, 기본 켬),
 *   바깥 투명 여백을 잘라 PNG data URL 로 저장한다(localStorage·저장 견적 50건 용량을 아낀다).
 */

export const SEAL_ACCEPT_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
/** 원본 파일 상한. 업로드 뒤 줄이므로 넉넉히 둔다 */
export const SEAL_MAX_FILE_BYTES = 10 * 1024 * 1024;
/** 저장하는 이미지의 긴 변(px). 견적서 직인 상자 최대 높이 120px 의 4배 이상이라 PDF 에서도 선명하다 */
export const SEAL_MAX_LONG_SIDE = 512;
/** 직인 상자 가로 최대 = 높이 × 이 값 */
export const SEAL_MAX_WIDTH_RATIO = 2.5;
export const SEAL_DEFAULT_SIZE = 48;

export interface Size {
  width: number;
  height: number;
}

/** 이미지 원래 크기와 상자 높이로 표시 크기를 정한다. 비율을 유지하고, 가로가 넘치면 가로에 맞춰 높이를 줄인다 */
export const fitSealBox = (natural: Size | null, boxHeight: number, maxWidthRatio = SEAL_MAX_WIDTH_RATIO): Size => {
  if (!natural || natural.width <= 0 || natural.height <= 0) return { width: boxHeight, height: boxHeight };
  const ratio = natural.width / natural.height;
  const maxW = boxHeight * maxWidthRatio;
  const w = boxHeight * ratio;
  if (w <= maxW) return { width: Math.round(w * 10) / 10, height: boxHeight };
  return { width: Math.round(maxW * 10) / 10, height: Math.round((maxW / ratio) * 10) / 10 };
};

/** 긴 변이 maxLongSide 를 넘으면 비율을 유지해 줄인 크기. 작으면 그대로(키우지 않는다) */
export const scaleToLongSide = (natural: Size, maxLongSide = SEAL_MAX_LONG_SIDE): Size => {
  const long = Math.max(natural.width, natural.height);
  if (long <= maxLongSide) return { width: natural.width, height: natural.height };
  const k = maxLongSide / long;
  return { width: Math.max(1, Math.round(natural.width * k)), height: Math.max(1, Math.round(natural.height * k)) };
};

/**
 * 흰색에 가까운 무채색 픽셀을 투명하게 한다(RGBA 배열을 바꾼다). 빨간 인주처럼 채도가 있는 픽셀은 건드리지 않는다.
 * 가장 어두운 채널이 hi 이상이면 완전 투명, lo~hi 사이는 경계가 부드럽게 반투명.
 * @returns 투명하게 바꾼 픽셀 수
 */
export const whiteToTransparent = (data: Uint8ClampedArray, hi = 242, lo = 205, maxChroma = 40): number => {
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const mn = Math.min(r, g, b);
    if (mn <= lo || Math.max(r, g, b) - mn > maxChroma) continue;
    const keep = mn >= hi ? 0 : (hi - mn) / (hi - lo);
    const a = Math.round(data[i + 3] * keep);
    if (a !== data[i + 3]) { data[i + 3] = a; changed++; }
  }
  return changed;
};

/** 알파가 alphaMin 이상인 픽셀을 모두 담는 가장 작은 사각형. 전부 투명이면 null */
export const opaqueBounds = (data: Uint8ClampedArray, width: number, height: number, alphaMin = 12): { x: number; y: number; width: number; height: number } | null => {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= alphaMin) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
};

/** 업로드 전 형식·용량 확인. 문제가 있으면 화면에 그대로 보일 안내 문구, 없으면 null */
export const checkSealFile = (file: { type: string; size: number }): string | null => {
  if (!(SEAL_ACCEPT_TYPES as readonly string[]).includes(file.type)) {
    return '직인 이미지는 PNG·JPG·WebP 파일만 올릴 수 있습니다.';
  }
  if (file.size > SEAL_MAX_FILE_BYTES) {
    return '파일이 너무 큽니다. 10MB 이하로 줄여서 다시 올려 주세요.';
  }
  return null;
};

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('이미지를 읽지 못했습니다.'));
    img.src = src;
  });

const readAsDataUrl = (file: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('파일을 읽지 못했습니다.'));
    r.readAsDataURL(file);
  });

export interface ProcessedSeal {
  dataUrl: string;
  width: number;
  height: number;
  /** 흰 배경을 투명하게 바꾼 픽셀 비율(0~1) */
  whiteRemoved: number;
}

/** 브라우저에서 직인 파일을 줄이고(긴 변 512px), 흰 배경을 지우고(선택), 바깥 투명 여백을 잘라 PNG data URL 로 만든다 */
export const processSealFile = async (file: Blob, opts: { removeWhite: boolean }): Promise<ProcessedSeal> => {
  const img = await loadImage(await readAsDataUrl(file));
  const size = scaleToLongSide({ width: img.naturalWidth, height: img.naturalHeight });
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('이미지를 처리하지 못했습니다.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, size.width, size.height);
  const pixels = ctx.getImageData(0, 0, size.width, size.height);
  const changed = opts.removeWhite ? whiteToTransparent(pixels.data) : 0;
  if (changed) ctx.putImageData(pixels, 0, 0);
  const box = opaqueBounds(pixels.data, size.width, size.height);
  if (!box) throw new Error('이미지가 비어 있습니다. 흰 배경 지우기를 끄고 다시 올려 보세요.');
  const out = document.createElement('canvas');
  out.width = box.width;
  out.height = box.height;
  const octx = out.getContext('2d');
  if (!octx) throw new Error('이미지를 처리하지 못했습니다.');
  octx.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
  return { dataUrl: out.toDataURL('image/png'), width: box.width, height: box.height, whiteRemoved: changed / (size.width * size.height) };
};
