import React, { useId, useRef, useState } from 'react';
import { useModalDialog } from './common/useModalDialog';
import { Icon } from './common/Icon';
import { SavedQuote } from '../types';
import type { PdfLayout } from '../utils/pdfLayoutPref';
import { SAVED_QUOTES_LIMIT, SAVE_FULL_MESSAGE, formatSavedAt } from '../utils/savedQuotesStorage';
import { filterSavedQuotes, truncateQueryForDisplay } from '../utils/savedQuotesSearch';

interface Props {
  savedQuotes: SavedQuote[];
  /** 저장에 성공하면 true. 실패하면(가득 참·저장 공간 부족) false 이고 입력한 이름을 지우지 않는다 */
  onSaveCurrent: (name: string) => boolean;
  onLoad: (quote: SavedQuote) => void;
  onDelete: (id: string) => void;
  onMergeExport: (selected: SavedQuote[]) => Promise<boolean>;
  onClose: () => void;
  isMerging: boolean;
  /** PDF 저장 방식. 병합 PDF 도 이 방식을 따른다(안내 문구만 달라진다) */
  pdfLayout?: PdfLayout;
}

const nf = new Intl.NumberFormat('ko-KR');

export default function SavedQuotesPanel({
  savedQuotes,
  onSaveCurrent,
  onLoad,
  onDelete,
  onMergeExport,
  onClose,
  isMerging,
  pdfLayout = 'fit',
}: Props) {
  const [saveName, setSaveName] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmLoadId, setConfirmLoadId] = useState<string | null>(null);
  // 검색어는 이 패널 안에서만 산다: 패널을 닫으면 컴포넌트가 사라지므로 다시 열면 비어 있다
  const [query, setQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  // Esc 닫기, Tab 이 창 안에서 돌기, 닫히면 「멀티 견적」 버튼으로 초점 복귀(ConfirmModal 과 같은 창 동작)
  const dialogRef = useModalDialog<HTMLDivElement>({ isOpen: true, onClose });

  const toggleSelect = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectedQuotes = selectedIds
    .map(id => savedQuotes.find(q => q.id === id))
    .filter((q): q is SavedQuote => q !== undefined);

  const isFull = savedQuotes.length >= SAVED_QUOTES_LIMIT;

  const isFiltering = query.trim() !== '';
  const visibleQuotes = isFiltering ? filterSavedQuotes(savedQuotes, query) : savedQuotes;
  const visibleIds = new Set(visibleQuotes.map(q => q.id));
  // 선택은 검색을 바꿔도 남는다. 검색에 가려진 선택도 병합에 들어가므로 그 수를 알려 준다
  const hiddenSelectedCount = isFiltering ? selectedQuotes.filter(q => !visibleIds.has(q.id)).length : 0;

  const clearSearch = () => {
    setQuery('');
    searchInputRef.current?.focus();
  };

  const handleSave = () => {
    // 목록이 가득 차도 막지 않고 App 에 맡긴다: 저장 버튼은 비활성이지만 Enter 키로 들어오면 App 이 거절 안내 토스트를 띄운다
    if (!saveName.trim()) return;
    if (onSaveCurrent(saveName.trim())) setSaveName('');
  };

  const handleMerge = async () => {
    if (selectedQuotes.length === 0) return;
    // App.tsx handles panel close on success via handleMergeExport
    await onMergeExport(selectedQuotes);
  };

  return (
    <div className="editor-kr fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="saved-quotes-dialog"
        className="relative w-full max-w-2xl mx-4 bg-white rounded-xl shadow-xl flex flex-col max-h-[85vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200">
          <h2 id={titleId} className="text-base font-semibold text-gray-800">멀티 견적</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-700 transition-colors"
            aria-label="멀티 견적 닫기"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Save current quote */}
        <div className="px-5 py-3 border-b border-gray-100 bg-gray-50">
          <p className="text-xs text-gray-500 mb-2">현재 작업 중인 견적서를 목록에 저장합니다.</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={saveName}
              onChange={e => setSaveName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSave()}
              placeholder="견적서 이름 (예: 문서 5천건 견적)"
              className="flex-1 text-sm border border-gray-300 rounded-md px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <button
              onClick={handleSave}
              disabled={!saveName.trim() || isFull}
              title={isFull ? SAVE_FULL_MESSAGE : undefined}
              className="px-3 py-1.5 text-sm bg-indigo-600 text-white rounded-md hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              저장
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-gray-500">
            저장됨 {savedQuotes.length}/{SAVED_QUOTES_LIMIT}개
          </p>
          {isFull && (
            <p role="alert" data-testid="saved-full-notice" className="mt-1 text-xs text-amber-700 [word-break:keep-all] [overflow-wrap:break-word]">
              {SAVE_FULL_MESSAGE}
            </p>
          )}
        </div>

        {/* Search */}
        {savedQuotes.length > 0 && (
          <div className="px-5 pt-3 pb-1">
            <div className="relative">
              <svg className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" />
              </svg>
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape' && query !== '') {
                    e.preventDefault();
                    e.stopPropagation();
                    setQuery('');
                  }
                }}
                placeholder="이름·고객사·견적번호로 검색"
                aria-label="저장된 견적서 검색"
                autoComplete="off"
                spellCheck={false}
                data-testid="saved-search-input"
                className="w-full text-sm border border-gray-300 rounded-md pl-8 pr-8 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              {query !== '' && (
                <button
                  type="button"
                  onClick={clearSearch}
                  aria-label="검색어 지우기"
                  title="검색어 지우기"
                  data-testid="saved-search-clear"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-600 rounded transition-colors"
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
            {isFiltering && (
              <p role="status" data-testid="saved-search-count" className="mt-1.5 text-[11px] text-gray-500">
                검색 결과 {visibleQuotes.length}건 / 전체 {savedQuotes.length}건
              </p>
            )}
          </div>
        )}

        {/* Quote list */}
        <div data-testid="saved-list-scroll" className="flex-1 min-h-[8.5rem] overflow-y-auto px-5 py-3">
          {savedQuotes.length === 0 ? (
            <div className="text-center text-sm text-gray-500 py-10">
              저장된 견적서가 없습니다.
            </div>
          ) : visibleQuotes.length === 0 ? (
            <div
              data-testid="saved-search-empty"
              className="text-center text-sm text-gray-500 py-10 px-2 [word-break:keep-all] [overflow-wrap:break-word]"
            >
              ‘{truncateQueryForDisplay(query)}’에 맞는 견적서가 없습니다.
            </div>
          ) : (
            <ul className="space-y-2">
              {visibleQuotes.map(q => {
                const isSelected = selectedIds.includes(q.id);
                const orderIdx = selectedIds.indexOf(q.id);
                return (
                  <li
                    key={q.id}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 transition-colors ${
                      isSelected
                        ? 'border-indigo-400 bg-indigo-50'
                        : 'border-gray-200 bg-white hover:bg-gray-50'
                    }`}
                  >
                    {/* Checkbox with order number */}
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={isSelected}
                      aria-label={isSelected ? `${q.name} 병합 선택 (${orderIdx + 1}번째)` : `${q.name} 병합 선택`}
                      data-testid="saved-select"
                      onClick={() => toggleSelect(q.id)}
                      className={`relative flex-shrink-0 w-6 h-6 rounded border-2 flex items-center justify-center text-xs font-semibold transition-colors ${
                        isSelected
                          ? 'border-indigo-500 bg-indigo-500 text-white'
                          : 'border-gray-300 text-transparent'
                      }`}
                    >
                      {isSelected ? orderIdx + 1 : ''}
                    </button>

                    {/* Info */}
                    <div className="flex-1 min-w-0 [word-break:keep-all] [overflow-wrap:break-word]">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span
                          title={q.name}
                          className="min-w-0 flex-1 text-sm font-semibold text-gray-800 truncate"
                          data-testid="saved-name"
                        >
                          {q.name}
                        </span>
                        {q.meta.customerName && (
                          <span title={q.meta.customerName} className="max-w-[40%] flex-shrink-0 text-xs text-gray-500 truncate">
                            {q.meta.customerName}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 mt-0.5">
                        <span className="text-xs text-gray-500">{formatSavedAt(q.savedAt)}</span>
                        {q.summary && (
                          <span className="text-xs text-indigo-700 font-medium">
                            합계 {nf.format(q.summary.grand)}원
                          </span>
                        )}
                        <span className="text-xs text-gray-500">항목 {q.items.length}건</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {confirmLoadId === q.id ? (
                        <div className="flex items-center gap-1 text-xs">
                          <span className="text-amber-600 font-medium">현재 작업이 교체됩니다.</span>
                          <button
                            onClick={() => { onLoad(q); setConfirmLoadId(null); }}
                            className="px-2 py-1 text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          >
                            확인
                          </button>
                          <button
                            onClick={() => setConfirmLoadId(null)}
                            className="px-2 py-1 text-gray-500 hover:bg-gray-100 rounded transition-colors"
                          >
                            취소
                          </button>
                        </div>
                      ) : confirmDeleteId === q.id ? (
                        <>
                          <button
                            onClick={() => { onDelete(q.id); setConfirmDeleteId(null); setSelectedIds(p => p.filter(x => x !== q.id)); }}
                            className="px-2 py-1 text-xs text-red-600 hover:bg-red-50 rounded transition-colors"
                          >
                            삭제 확인
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-xs text-gray-500 hover:bg-gray-100 rounded transition-colors"
                          >
                            취소
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={() => setConfirmLoadId(q.id)}
                            title="이 견적서 불러오기"
                            className="px-2 py-1 text-xs text-blue-600 hover:bg-blue-50 rounded transition-colors"
                          >
                            불러오기
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(q.id)}
                            title="삭제"
                            className="p-1 text-gray-300 hover:text-red-400 rounded transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 pt-3 pb-4 border-t border-gray-200 bg-gray-50 rounded-b-xl">
          {/* Page order preview */}
          {selectedQuotes.length > 0 && (
            <div className="mb-3 rounded-lg bg-gray-50 border border-gray-200 px-3 py-2.5">
              {/* Cap at ~3.5 chip rows so many selections scroll here instead of pushing the merge button off screen */}
              <div
                data-testid="merge-order-chips"
                className="flex items-center gap-1.5 flex-wrap mb-1 max-h-[5.75rem] overflow-y-auto overscroll-contain pr-1"
              >
                <svg className="w-3.5 h-3.5 text-indigo-500 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                <span className="text-xs font-semibold text-gray-700">페이지 순서</span>
                {selectedQuotes.map((q, i) => (
                  <React.Fragment key={q.id}>
                    <span title={q.name} className="text-xs text-gray-800 font-medium bg-white border border-gray-200 rounded px-1.5 py-0.5 inline-block align-bottom max-w-[12rem] truncate">
                      {i + 1}. {q.name}
                    </span>
                    {i < selectedQuotes.length - 1 && (
                      <Icon name="arrowRight" size={12} className="inline-block text-indigo-400" />
                    )}
                  </React.Fragment>
                ))}
              </div>
              <p className="text-[11px] text-gray-500 [word-break:keep-all] [overflow-wrap:break-word]">
                {pdfLayout === 'paged'
                  ? '선택한 견적서가 순서대로 합쳐져 하나의 PDF 파일로 저장됩니다. 견적이 길면 여러 쪽으로 나뉘고, 쪽 번호는 견적마다 따로 붙습니다.'
                  : '선택한 견적서가 순서대로 각 1페이지씩 합쳐져 하나의 PDF 파일로 저장됩니다.'}
              </p>
            </div>
          )}

          {hiddenSelectedCount > 0 && (
            <p
              role="status"
              data-testid="hidden-selected-notice"
              className="mb-2 text-xs text-amber-700 [word-break:keep-all] [overflow-wrap:break-word]"
            >
              검색에 가려진 선택 {hiddenSelectedCount}건도 함께 병합됩니다.
            </p>
          )}

          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">
              {selectedIds.length > 0 ? `${selectedIds.length}개 선택됨` : '병합할 견적서를 체크하세요'}
            </span>
            <button
              onClick={handleMerge}
              disabled={selectedIds.length === 0 || isMerging}
              className="flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {isMerging ? (
                <>
                  <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                  </svg>
                  생성 중...
                </>
              ) : (
                <>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                  {selectedIds.length > 0 ? `${selectedIds.length}개 ` : ''}병합 PDF
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
