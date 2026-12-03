/**
 * Each real export/save path must call logUsage exactly once after success,
 * and never when the action failed.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  logUsage: vi.fn(),
  html2canvas: vi.fn(),
  download: vi.fn(),
  saveAs: vi.fn(),
  reactPdfToBlob: vi.fn(),
}));

vi.mock('./usageLog', () => ({ logUsage: mocks.logUsage }));
vi.mock('html2canvas', () => ({ default: mocks.html2canvas }));
vi.mock('downloadjs', () => ({ default: mocks.download }));
vi.mock('file-saver', () => ({ saveAs: mocks.saveAs }));
vi.mock('sonner', () => ({
  toast: { loading: vi.fn(), success: vi.fn(), error: vi.fn() },
}));
vi.mock('./fontLoader', () => ({
  loadNanumSquareFonts: vi.fn(async () => undefined),
  registerNanumSquareFont: vi.fn(),
}));
vi.mock('./textExtractor', () => ({ extractTextElements: vi.fn(() => []) }));
vi.mock('./html2canvasMetrics', () => ({ installFontMetricsFix: vi.fn(() => () => undefined) }));
vi.mock('jspdf', () => {
  // Any method returns a harmless value; output() returns a Blob.
  class FakeJsPdf {
    constructor() {
      return new Proxy(this, {
        get(_target, prop) {
          if (prop === 'output') return () => new Blob(['%PDF'], { type: 'application/pdf' });
          if (prop === 'getNumberOfPages') return () => 1;
          if (prop === 'then') return undefined;
          return () => undefined;
        },
      });
    }
  }
  return { default: FakeJsPdf };
});
vi.mock('@react-pdf/renderer', () => ({
  pdf: () => ({ toBlob: mocks.reactPdfToBlob }),
}));
vi.mock('../components/QuotePDFDocument', () => ({ QuotePDFDocument: () => null }));

import { exportToImage, exportToPdf, exportMergedPdf } from './exportPdf';
import { exportToCSV, exportToJSON, exportQuoteCsv } from './exportUtils';
import { downloadQuotePdf } from './downloadPdf';
import { useSavedQuotes } from '../hooks/useSavedQuotes';
import type { QuoteItem, QuoteMeta, CalculationResult } from '../types';

const items = [{ section: 'A', item: 'x', qty: 1, unitPrice: 100 }] as unknown as QuoteItem[];
const meta = { quoteNo: 'Q1', customerName: '고객' } as unknown as QuoteMeta;

function mountElement(id: string): HTMLElement {
  const el = document.createElement('div');
  el.id = id;
  Object.defineProperty(el, 'offsetWidth', { configurable: true, value: 1122 });
  Object.defineProperty(el, 'offsetHeight', { configurable: true, value: 1587 });
  document.body.appendChild(el);
  return el;
}

const fakeCanvas = () => ({
  width: 2244,
  height: 3174,
  toDataURL: () => 'data:image/jpeg;base64,AAAA',
  toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['png'], { type: 'image/png' })),
});

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '';
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0), 0));
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('PNG export', () => {
  it('성공하면 png_export 를 한 번 기록한다', async () => {
    mountElement('preview-panel');
    mocks.html2canvas.mockResolvedValue(fakeCanvas());
    await exportToImage('preview-panel', 'f');
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('png_export');
  });

  it('캡처가 실패하면 기록하지 않는다', async () => {
    mountElement('preview-panel');
    mocks.html2canvas.mockRejectedValue(new Error('capture failed'));
    await exportToImage('preview-panel', 'f');
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});

describe('PDF export (single)', () => {
  it('성공하면 pdf_export 를 한 번 기록한다', async () => {
    mountElement('pdf-preview-panel');
    mocks.html2canvas.mockResolvedValue(fakeCanvas());
    await exportToPdf('pdf-preview-panel', 'f');
    expect(mocks.download).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('pdf_export', { kind: 'single' });
  });

  it('캡처가 실패하면 기록하지 않는다', async () => {
    mountElement('pdf-preview-panel');
    mocks.html2canvas.mockRejectedValue(new Error('capture failed'));
    await exportToPdf('pdf-preview-panel', 'f');
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});

describe('PDF export (merged)', () => {
  const quotes = [
    { name: 'a', meta, items },
    { name: 'b', meta, items },
  ];

  it('성공하면 pdf_export(merged) 를 한 번 기록한다', async () => {
    mountElement('pdf-merge-panel');
    mocks.html2canvas.mockResolvedValue(fakeCanvas());
    const ok = await exportMergedPdf(quotes, 'm', vi.fn());
    expect(ok).toBe(true);
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('pdf_export', { kind: 'merged', quote_count: 2 });
  });

  it('렌더 패널이 없어 실패하면 기록하지 않는다', async () => {
    const ok = await exportMergedPdf(quotes, 'm', vi.fn());
    expect(ok).toBe(false);
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});

describe('PDF export (react-pdf, downloadQuotePdf)', () => {
  it('성공하면 pdf_export 를 한 번 기록한다', async () => {
    mocks.reactPdfToBlob.mockResolvedValue(new Blob(['%PDF']));
    await downloadQuotePdf(meta, {} as CalculationResult, 'f');
    expect(mocks.saveAs).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('pdf_export', { kind: 'react_pdf' });
  });

  it('생성이 실패하면 기록하지 않는다', async () => {
    mocks.reactPdfToBlob.mockRejectedValue(new Error('render failed'));
    await downloadQuotePdf(meta, {} as CalculationResult, 'f');
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});

describe('CSV / JSON export', () => {
  it('exportQuoteCsv(화면 CSV) 성공 시 csv_export 를 한 번 기록한다', () => {
    exportQuoteCsv(items, 'q.csv');
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('csv_export', { item_count: 1 });
  });

  it('exportToCSV 성공 시 csv_export 를 한 번 기록한다', () => {
    exportToCSV(items, 'Q1');
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('csv_export', { item_count: 1 });
  });

  it('exportToJSON 성공 시 json_export 를 한 번 기록한다', () => {
    exportToJSON(items, meta);
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('json_export', { item_count: 1 });
  });

  it('파일 생성이 실패하면 CSV·JSON 모두 기록하지 않는다', () => {
    URL.createObjectURL = vi.fn(() => {
      throw new Error('blob failed');
    });
    expect(() => exportQuoteCsv(items, 'q.csv')).toThrow();
    expect(() => exportToCSV(items, 'Q1')).toThrow();
    expect(() => exportToJSON(items, meta)).toThrow();
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});

describe('저장 견적(useSavedQuotes.saveQuote)', () => {
  it('저장할 때 quote_save 를 한 번 기록한다(견적 내용은 보내지 않는다)', () => {
    localStorage.clear();
    const { result } = renderHook(() => useSavedQuotes());
    act(() => {
      result.current.saveQuote('이름', meta, items);
    });
    expect(mocks.logUsage).toHaveBeenCalledTimes(1);
    expect(mocks.logUsage).toHaveBeenCalledWith('quote_save', { item_count: 1 });
  });

  it('삭제·이름 변경은 기록하지 않는다', () => {
    localStorage.clear();
    const { result } = renderHook(() => useSavedQuotes());
    let id = '';
    act(() => {
      id = result.current.saveQuote('이름', meta, items) ?? '';
    });
    mocks.logUsage.mockClear();
    act(() => {
      result.current.renameSavedQuote(id, '새 이름');
      result.current.removeSavedQuote(id);
    });
    expect(mocks.logUsage).not.toHaveBeenCalled();
  });
});
