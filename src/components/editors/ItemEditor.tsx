import React, { useState, useEffect } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import type { QuoteItem, CalculationResult, OnpremSectionKey, QuoteMeta } from '../../types';
import { applyOnpremLayout, isOnpremLayoutRow, onpremSectionNote } from '../../utils/onpremQuote';
import { generateId } from '../../hooks/useQuote';
import { ONPREM_LAYOUTS, ONPREM_SECTIONS, QUICK_ADD_CATALOG, SAAS_SECTIONS, type CategorySection, type OnpremLayoutId } from '../../constants';
import { toKRW } from '../../utils/formatters';
import { SortableItemRow } from './SortableItemRow';
import { AutoGrowTextarea } from '../common/AutoGrowTextarea';

/** 구분 키를 사람이 읽는 이름으로 (라벨 편집 창의 왼쪽 글자) */
const SECTION_KEY_LABEL: Partial<Record<string, string>> = {
  SaaS: '문서',
  Credit: '크레딧',
  Service: '프리미엄 서비스',
  Option: '추가 옵션',
  License: '라이선스',
  ThirdParty: '3rd Party',
  Labor: '인건비',
  Tenant: '테넌트',
};

const isEditableSection = (section: string, isOnprem: boolean): boolean =>
  (isOnprem ? ONPREM_SECTIONS : SAAS_SECTIONS).some(s => s === section);

/** 구축형 빠른 추가 버튼 묶음. 키는 QUICK_ADD_CATALOG 에 있다. */
const ONPREM_QUICK_ADD_GROUPS: ReadonlyArray<{ section: CategorySection; headingClass: string; keys: readonly string[] }> = [
  {
    section: 'License',
    headingClass: 'text-gray-500',
    keys: ['onpremLicenseProd', 'onpremLicenseDev', 'onpremAccount', 'onpremDialogueFlow', 'onpremSealManagement'],
  },
  { section: 'ThirdParty', headingClass: 'text-gray-500', keys: ['onpremThirdParty'] },
  { section: 'Labor', headingClass: 'text-gray-500', keys: ['onpremIntegration'] },
  { section: 'Tenant', headingClass: 'text-gray-500', keys: ['onpremTenant'] },
];

interface ItemEditorProps {
  items: QuoteItem[];
  calculation: CalculationResult;
  categoryLabels: { section: string; label: string; labelEn?: string }[];
  actions: {
    setItems: React.Dispatch<React.SetStateAction<QuoteItem[]>>;
    addManyRows: (factory: () => Omit<QuoteItem, 'id'>, n: number) => void;
    removeRow: (id: string) => void;
    updateRow: (id: string, patch: Partial<QuoteItem>) => void;
    duplicateRow: (id: string) => void;
    reorderRow: (activeId: string, overId: string) => void;
    updateCategoryLabel: (section: string, label: string, labelEn?: string) => void;
    resetCategoryLabels: () => void;
  };
  openConfirm: (title: string, message: string, onConfirm: () => void, isDestructive?: boolean) => void;
  isEditing: boolean;
  showDiscount?: boolean;
  sector?: 'general' | 'public' | 'subsidy';
  /** 구축형 견적서(brandingMode 'onprem')면 구축형 빠른 추가만 보이고 고객 구분 탭·지원율 입력은 숨긴다 */
  isOnprem?: boolean;
  /** 구축형 구분별 참고 문구(meta.onpremSectionNotes)와 바꾸는 함수 */
  sectionNotes?: QuoteMeta['onpremSectionNotes'];
  onSectionNotesChange?: (section: OnpremSectionKey, text: string) => void;
  onSectorChange?: (sector: 'general' | 'public' | 'subsidy') => void;
  subsidyRate?: number;
  onSubsidyRateChange?: (rate: number) => void;
}

export const ItemEditor: React.FC<ItemEditorProps> = ({
  items,
  calculation,
  categoryLabels,
  actions,
  openConfirm,
  isEditing,
  showDiscount,
  sector,
  isOnprem = false,
  sectionNotes,
  onSectionNotesChange,
  onSectorChange,
  subsidyRate,
  onSubsidyRateChange,
}) => {
  const [repeatCount, setRepeatCount] = useState(1);
  const [lastFocusedRow, setLastFocusedRow] = useState<string | null>(null);
  // 구축형은 고객 구분 계산을 쓰지 않는다(quoteCalcOptions). 화면도 일반 기업용과 같게 그린다.
  const activeSector = isOnprem ? 'general' : (sector ?? 'general');
  const setActiveSector = (s: 'general' | 'public' | 'subsidy') => onSectorChange?.(s);
  const [showCategoryEditor, setShowCategoryEditor] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const activeSensors = isEditing ? sensors : undefined;

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (active.id !== over?.id) {
      actions.reorderRow(active.id as string, over?.id as string);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!lastFocusedRow) return;
      if (e.ctrlKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        actions.duplicateRow(lastFocusedRow);
        toast.success('행이 복제되었습니다.');
      } else if (e.key === 'Delete') {
        const target = e.target as HTMLElement;
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable) return;

        e.preventDefault();
        openConfirm('행 삭제', '선택한 행을 삭제하시겠습니까?', () => {
          actions.removeRow(lastFocusedRow);
          toast.success('행이 삭제되었습니다.');
        }, true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lastFocusedRow, actions, openConfirm]);

  // 구축형 구성 프리셋: 이미 On-premise (4Core) 행이 있으면 바꾸기 전에 확인한다
  const applyLayout = (layout: OnpremLayoutId, label: string) => {
    const run = () => {
      actions.setItems(prev => applyOnpremLayout(prev, layout, generateId));
      toast.success(`라이선스를 ${label} 구성으로 넣었습니다.`);
    };
    const existing = items.filter(isOnpremLayoutRow).length;
    if (existing === 0) {
      run();
      return;
    }
    openConfirm(
      `${label} 구성으로 바꾸기`,
      `지금 있는 On-premise (4Core) 라이선스 ${existing}행을 ${label} 구성으로 바꿉니다. 그 행에 입력한 수량·할인율·비고는 사라집니다. 계속할까요?`,
      run,
    );
  };

  // 동적 카테고리 라벨 헬퍼 함수
  const getLabelFull = (section: string): string => {
    const cat = categoryLabels.find(c => c.section === section);
    if (!cat) return section;
    return cat.labelEn ? `${cat.label} (${cat.labelEn})` : cat.label;
  };

  const getLabel = (section: string): string => {
    const cat = categoryLabels.find(c => c.section === section);
    return cat ? cat.label : section;
  };

  return (
    <div className="space-y-8 pb-20 relative">
      {/* Section Header */}
      <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100 text-gray-600">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
            <line x1="3" y1="6" x2="21" y2="6" />
            <path d="M16 10a4 4 0 0 1-8 0" />
          </svg>
        </div>
        <h2 className="text-lg font-semibold text-gray-900">항목 관리</h2>
        <span className="ml-auto text-xs font-medium text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
          총 {items.length}개
        </span>
      </div>

      <fieldset disabled={!isEditing} className={!isEditing ? 'opacity-60' : ''}>
        <div className="space-y-6">
          {/* Quick Add Toolbar */}
          <div className="rounded-xl border border-[var(--forcs-border)] bg-white p-5 transition-colors">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex items-center gap-2">
                                <h3 className="text-sm font-semibold text-[var(--forcs-text)]">항목 편집</h3>
                <button
                  onClick={() => setShowCategoryEditor(true)}
                  className="ml-2 text-[10px] font-medium text-gray-400 hover:text-[var(--forcs-blue)] transition-colors flex items-center gap-1"
                  title="카테고리 라벨 편집"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
              </div>

              {/* Sector Tabs (구축형은 숨김) */}
              {!isOnprem && (
              <div className="flex rounded-lg bg-gray-100 p-1">
                <button
                  onClick={() => setActiveSector('general')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${activeSector === 'general'
                    ? 'bg-white text-[var(--forcs-blue)]'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  일반 기업용
                </button>
                <button
                  onClick={() => setActiveSector('public')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${activeSector === 'public'
                    ? 'bg-white text-[var(--forcs-blue)]'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  정부·공공기관용
                </button>
                <button
                  onClick={() => setActiveSector('subsidy')}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${activeSector === 'subsidy'
                    ? 'bg-white text-[var(--forcs-blue)]'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  지원사업용
                </button>
              </div>
              )}
            </div>

            {/* 지원사업용 선택 시: 지원율 입력 */}
            {activeSector === 'subsidy' && (
              <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
                <label className="text-xs font-semibold text-gray-700">지원율 (%)</label>
                <input
                  type="text"
                  // numeric-input-ok: 지원율(%) 소수 입력, 천 단위 쉼표 없음
                  inputMode="decimal"
                  value={subsidyRate ? String(subsidyRate) : ''}
                  placeholder="0"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    // 숫자와 소수점만 허용
                    const raw = e.target.value.replace(/[^0-9.]/g, '');
                    const n = raw === '' ? 0 : Number(raw);
                    const clamped = Math.max(0, Math.min(100, Number.isFinite(n) ? n : 0));
                    onSubsidyRateChange?.(clamped);
                  }}
                  className="w-24 h-8 rounded-lg border border-gray-300 bg-white px-2 text-sm text-right tabular-nums focus:border-[var(--forcs-navy)] focus:outline-none focus:ring-2 focus:ring-[var(--forcs-focus)]"
                />
                <span className="text-xs text-gray-600">
                  지원금 = 정가합계 × 지원율 · 부가세 = 정가합계 × 10% · 합계 = 정가합계 + 부가세 − 지원금
                </span>
              </div>
            )}

            {/* Category Editor Modal */}
            {showCategoryEditor && (
              <div className="editor-kr fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setShowCategoryEditor(false)}>
                <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm" onClick={e => e.stopPropagation()}>
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-semibold text-gray-900">항목 라벨 편집</h3>
                    <button onClick={() => setShowCategoryEditor(false)} className="text-gray-400 hover:text-gray-600">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                  <div className="space-y-3">
                    {categoryLabels.filter(cat => isEditableSection(cat.section, isOnprem)).map((cat) => (
                      <div key={cat.section} className="flex items-center gap-3">
                        <span className="text-xs text-gray-400 w-24 shrink-0">{SECTION_KEY_LABEL[cat.section] ?? cat.section}</span>
                        <input
                          type="text"
                          className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-sm focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] outline-none"
                          value={cat.label}
                          onChange={(e) => actions.updateCategoryLabel(cat.section, e.target.value)}
                          placeholder="라벨 입력"
                        />
                      </div>
                    ))}
                  </div>
                  <div className="mt-6 flex justify-between items-center">
                    <button
                      onClick={() => {
                        actions.resetCategoryLabels();
                        toast.success('기본값으로 복원되었습니다.');
                      }}
                      className="text-xs text-gray-500 hover:text-red-500 transition-colors"
                    >
                      기본값 복원
                    </button>
                    <button
                      onClick={() => {
                        setShowCategoryEditor(false);
                        toast.success('카테고리 라벨이 저장되었습니다.');
                      }}
                      className="inline-flex h-9 items-center rounded-lg bg-[var(--forcs-navy)] px-5 text-sm font-semibold text-white hover:bg-[var(--forcs-navy-dark)] transition-colors"
                    >
                      저장
                    </button>
                  </div>
                </div>
              </div>
            )}

            {isOnprem ? (
              <div className="space-y-6" data-testid="onprem-quick-add">
                <div data-testid="onprem-layouts">
                  <h4 className="mb-1 text-xs font-semibold text-gray-500">구성 한 번에 넣기</h4>
                  <p className="mb-3 text-[11px] text-gray-400">On-premise (4Core) 라이선스 행을 고른 구성으로 바꿉니다. 할인율은 비워 두니 견적에 맞게 넣어 주세요.</p>
                  <div className="flex flex-wrap gap-2">
                    {ONPREM_LAYOUTS.map(layout => (
                      <button
                        key={layout.id}
                        type="button"
                        data-onprem-layout={layout.id}
                        title={layout.rows.map(r => `${r.division} ${r.qty}`).join(' · ')}
                        onClick={() => applyLayout(layout.id, layout.label)}
                        className="inline-flex h-8 items-center rounded-lg border border-[var(--forcs-navy-line)] bg-[var(--forcs-navy-soft)] px-3 text-xs font-semibold text-[var(--forcs-navy)] transition-colors hover:bg-white"
                      >
                        {layout.label}
                      </button>
                    ))}
                  </div>
                </div>
                {ONPREM_QUICK_ADD_GROUPS.map(group => (
                  <div key={group.section}>
                    <h4 className={`mb-3 text-xs font-semibold ${group.headingClass}`}>항목: {getLabel(group.section)}</h4>
                    <div className="flex flex-wrap gap-2">
                      {group.keys.map(key => {
                        const item = QUICK_ADD_CATALOG[key];
                        if (!item) return null;
                        return (
                          <button
                            key={key}
                            type="button"
                            data-quick-add={key}
                            onClick={() => {
                              actions.addManyRows(item.factory, 1);
                              toast.success(`${item.label} 항목을 추가했습니다.`);
                            }}
                            className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                          >
                            + {item.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {ONPREM_SECTIONS.filter(sec => items.some(it => it.section === sec)).length > 0 && (
                  <div className="space-y-3 border-t border-gray-100 pt-4" data-testid="onprem-section-notes">
                    <h4 className="text-xs font-semibold text-gray-500">구분 표 아래 참고 문구</h4>
                    {ONPREM_SECTIONS.filter(sec => items.some(it => it.section === sec)).map(sec => (
                      <label key={sec} className="block">
                        <span className="mb-1 block text-[11px] font-semibold text-gray-500">{getLabel(sec)}</span>
                        <AutoGrowTextarea
                          className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                          minRows={3}
                          value={onpremSectionNote(sectionNotes, sec)}
                          onChange={e => onSectionNotesChange?.(sec, e.target.value)}
                          placeholder="비워 두면 견적서에 나오지 않습니다"
                          data-section-note={sec}
                        />
                      </label>
                    ))}
                    <p className="text-[11px] text-gray-400">줄 앞에 ! 를 붙이면 견적서에서 빨간 글자로 강조합니다.</p>
                  </div>
                )}
              </div>
            ) : (
            <div className="space-y-6">
              {/* 1. Document (문서) */}
              <div>
                <h4 className="mb-3 text-xs font-semibold text-gray-500">항목: {getLabel('SaaS')}</h4>
                <div className="flex flex-wrap gap-2">
                  {(activeSector === 'public'
                    ? ['public1k']
                    : ['enterprise2000', 'creditDoc', 'subscriptionBiz', 'subscriptionPersonal', 'additionalDoc']
                  ).map(key => {
                    const item = QUICK_ADD_CATALOG[key];
                    if (!item) return null;
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          actions.addManyRows(item.factory, 1);
                          toast.success(`${item.label}을 추가했습니다.`);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                      >
                        + {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Credit (크레딧) */}
              <div>
                <h4 className="mb-3 text-xs font-semibold text-gray-500">항목: {getLabel('Credit')}</h4>
                <div className="flex flex-wrap gap-2">
                  {['credit100k'].map(key => {
                    const item = QUICK_ADD_CATALOG[key];
                    if (!item) return null;
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          actions.addManyRows(item.factory, 1);
                          toast.success(`${item.label}을 추가했습니다.`);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                      >
                        + {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Premium Service (프리미엄 서비스) */}
              <div>
                <h4 className="mb-3 text-xs font-semibold text-gray-500">항목: {getLabel('Service')}</h4>
                <div className="flex flex-wrap gap-2">
                  {(activeSector === 'public'
                    ? ['setupGeneral', 'setupAccount', 'training1h', 'brandingKakao', 'brandingSms', 'brandingEmail']
                    : ['formSetup3Free', 'accountSetupFree', 'training1HFree']
                  ).map(key => {
                    const item = QUICK_ADD_CATALOG[key];
                    if (!item) return null;
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          actions.addManyRows(item.factory, 1);
                          toast.success(`${item.label}을 추가했습니다.`);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                      >
                        + {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Additional Options (추가 옵션) */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-xs font-semibold text-gray-500">항목: {getLabel('Option')}</h4>
                  <button
                    onClick={() => {
                      const allOptions = [
                        'addOnSmsAlert',
                        'addOnSmsEmailAuth',
                        'addOnPersonalAuth',
                        'addOnCorpAuth',
                        'addOnTimestamp',
                        'addOnEdocStorage',
                        'addOnKakaoBrand',
                        'addOnSmsCallerId',
                        'addOnEmailFrom',
                      ];
                      allOptions.forEach(key => {
                        const item = QUICK_ADD_CATALOG[key];
                        if (item) {
                          actions.addManyRows(item.factory, 1);
                        }
                      });
                      toast.success('모든 추가 옵션이 추가되었습니다.');
                    }}
                    className="inline-flex h-7 items-center rounded-lg px-2 text-xs font-semibold text-[var(--forcs-navy)] hover:bg-gray-100 transition-colors"
                  >
                    + 모두 추가
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[
                    'addOnSmsAlert',
                    'addOnSmsEmailAuth',
                    'addOnPersonalAuth',
                    'addOnCorpAuth',
                    'addOnTimestamp',
                    'addOnEdocStorage',
                    'addOnKakaoBrand',
                    'addOnSmsCallerId',
                    'addOnEmailFrom',
                  ].map(key => {
                    const item = QUICK_ADD_CATALOG[key];
                    if (!item) return null;
                    return (
                      <button
                        key={key}
                        onClick={() => {
                          actions.addManyRows(item.factory, 1);
                          toast.success(`${item.label}을 추가했습니다.`);
                        }}
                        className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50"
                      >
                        + {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            )}
          </div>

          {/* Items List */}
          < div className="space-y-4 min-h-[200px]" >
            <DndContext sensors={activeSensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={items.map(i => i.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {items.map((item, index) => (
                      <SortableItemRow
                        key={item.id}
                        item={item}
                        index={index}
                        categoryLabels={categoryLabels}
                        onUpdate={patch => actions.updateRow(item.id, patch)}
                        onRemove={() => actions.removeRow(item.id)}
                        onFocus={() => setLastFocusedRow(item.id)}
                        isFocused={lastFocusedRow === item.id}
                        showDiscount={activeSector === 'subsidy' ? false : showDiscount}
                        isOnprem={isOnprem}
                      />
                    ))}
                  </AnimatePresence>
                </div>
              </SortableContext>
            </DndContext>

            {
              items.length === 0 && (
                <div className="flex h-48 flex-col items-center justify-center gap-4 rounded-xl border-2 border-dashed border-gray-200 bg-gray-50/50 text-sm text-gray-400 transition-colors hover:bg-gray-50 hover:border-gray-300">
                  <div className="rounded-full bg-white p-4 ring-1 ring-gray-100">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-gray-300">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </div>
                  <div className="text-center">
                    <p className="font-medium text-gray-600">견적 항목이 없습니다</p>
                    <p className="mt-1 text-xs">위 '빠른 추가' 버튼을 눌러 항목을 추가하세요.</p>
                  </div>
                </div>
              )
            }
          </div >
        </div >
      </fieldset >

      {/* Sticky Summary Bar */}
      < div className="sticky bottom-0 z-20 -mx-6 -mb-6 border-t border-[var(--forcs-border)] bg-white p-4 sm:mx-0 sm:mb-0 sm:rounded-xl sm:border" >
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs font-medium text-gray-500">총 견적 금액</span>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-semibold tabular-nums text-[var(--forcs-navy)]">{toKRW(calculation.grand)}</span>
              {showDiscount !== false && calculation.discountAmount > 0 && (
                <span className="text-xs text-gray-400 line-through">
                  정가 {toKRW(calculation.msrpSum)}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex flex-col items-end text-xs text-gray-500">
              <span>공급가 합계: {toKRW(calculation.supplyPriceSum)}</span>
              {showDiscount !== false && calculation.discountAmount > 0 && (
                <span className="font-medium text-[var(--forcs-navy)]">
                  {activeSector === 'subsidy' ? '지원 금액' : '할인 금액'} ({calculation.totalDiscountPct.toFixed(0)}%): -{toKRW(calculation.discountAmount)}
                </span>
              )}
              <span>부가세({calculation.vatRate}%): {toKRW(calculation.vatSum)}</span>
              {calculation.roundingCut > 0 && (
                <span className="text-slate-500 font-medium">단수 절사: -{toKRW(calculation.roundingCut)}</span>
              )}
            </div>
            <button
              className="inline-flex h-9 items-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            >
              위로
            </button>
          </div>
        </div>
      </div >
    </div >
  );
};
