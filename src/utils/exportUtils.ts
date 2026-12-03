import { QuoteItem, QuoteMeta } from '../types';
import { logUsage } from './usageLog';

/**
 * 견적 품목 목록을 CSV 파일로 저장합니다.
 */
export const exportToCSV = (items: QuoteItem[], quoteNo: string = 'draft'): void => {
  const header = [
    'section',
    'category',
    'item',
    'unitLabel',
    'qty',
    'unitPrice',
    'discountPct',
    'notes',
  ];

  const lines = [header.join(',')].concat(
    items.map(row =>
      header
        .map(key => {
          const raw = row[key as keyof QuoteItem] ?? '';
          const value = String(raw).replace(/"/g, '""');
          return value.includes(',') || value.includes('\n') ? `"${value}"` : value;
        })
        .join(',')
    )
  );

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = `eformsign_quote_${quoteNo}.csv`;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
  void logUsage('csv_export', { item_count: items.length });
};

/**
 * 견적 메타와 품목 목록을 JSON 파일로 저장합니다.
 */
export const exportToJSON = (items: QuoteItem[], meta: QuoteMeta): void => {
  const data = { meta, items };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = `eformsign_quote_${meta.quoteNo || 'draft'}.json`;
  anchor.click();
  URL.revokeObjectURL(anchor.href);
  void logUsage('json_export', { item_count: items.length });
};

/**
 * 화면의 "CSV 내보내기"에서 쓰는 한글 머리글 CSV(엑셀용 BOM 포함)를 저장합니다.
 */
export const exportQuoteCsv = (items: QuoteItem[], fileName: string): void => {
  const headers = ['섹션', '항목명', '수량', '단가', '금액', '할인율', '제안가', '비고'];
  const rows = items.map(item => [
    item.section,
    item.item,
    item.qty,
    item.unitPrice,
    item.qty * item.unitPrice,
    item.discountPct ?? 0,
    Math.round(item.qty * item.unitPrice * (1 - (item.discountPct ?? 0) / 100)),
    item.note || item.notes || '',
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  void logUsage('csv_export', { item_count: items.length });
};
