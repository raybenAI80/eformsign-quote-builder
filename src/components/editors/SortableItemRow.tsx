import React, { useState, useCallback } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import { QuoteItem } from '../../types';
import { clamp, parseNum } from '../../utils/helpers';
import { RichTextEditor } from '../RichTextEditor';
import { ThousandsInput } from '../common/ThousandsInput';
import { parseThousands } from '../../utils/thousands';
import { ONPREM_DIVISIONS, ONPREM_GRADES, ONPREM_SECTIONS, SAAS_SECTIONS } from '../../constants';
import { AutoGrowTextarea } from '../common/AutoGrowTextarea';

export interface SortableItemRowProps {
    item: QuoteItem;
    index: number;
    categoryLabels: { section: string; label: string }[];
    onUpdate: (patch: Partial<QuoteItem>) => void;
    onRemove: () => void;
    onFocus: () => void;
    isFocused: boolean;
    showDiscount?: boolean;
    /** 구축형 견적서면 구분(운영계·개발계)·단위·협의 필요 칸을 보이고, 구분 선택 목록을 구축형 4종으로 줄인다 */
    isOnprem?: boolean;
}

/** M/M(인월) 입력칸. 소수 1자리까지 받는다(예: 0.5, 2.5). 천 단위 쉼표가 필요 없는 작은 수라 ThousandsInput 을 쓰지 않는다. */
const MmInput: React.FC<{ value: number; onChange: (v: number) => void }> = ({ value, onChange }) => {
    const [text, setText] = useState(value > 0 ? String(value) : '');
    const shown = parseNum(text) === value || (text === '' && value === 0) ? text : String(value);
    return (
        <input
            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-right text-sm tabular-nums outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
            type="text"
            // numeric-input-ok: M/M 은 소수 1자리(0.5 등)를 받아야 하고 천 단위 쉼표가 필요 없다
            inputMode="decimal"
            value={shown}
            onChange={e => {
                const raw = e.target.value.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');
                const m = /^(\d*)(\.\d?)?/.exec(raw);
                const next = m ? m[1] + (m[2] ?? '') : '';
                setText(next);
                onChange(Math.round(parseNum(next) * 10) / 10);
            }}
            placeholder="0"
            aria-label="M/M"
            data-testid="onprem-mm"
        />
    );
};

export const SortableItemRow: React.FC<SortableItemRowProps> = ({
    item,
    index,
    categoryLabels,
    onUpdate,
    onRemove,
    onFocus,
    isFocused,
    showDiscount,
    isOnprem = false,
}) => {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });

    // 할인단가 로컬 편집 상태 — 타이핑 중에는 로컬 값, blur 시 computed로 복귀
    const [isEditingOfferPrice, setIsEditingOfferPrice] = useState(false);
    const [localOfferPrice, setLocalOfferPrice] = useState('');

    // offerUnitPrice가 있으면 직접 사용 (반올림 오차 없음), 없으면 % 역산
    const computedOfferPrice = typeof item.offerUnitPrice === 'number' && item.offerUnitPrice >= 0
        ? item.offerUnitPrice
        : (typeof item.unitPrice === 'number' && item.unitPrice > 0
            ? Math.round(item.unitPrice * (1 - (item.discountPct ?? 0) / 100))
            : 0);

    const handleOfferPriceFocus = useCallback(() => {
        setIsEditingOfferPrice(true);
        setLocalOfferPrice(computedOfferPrice > 0 ? String(computedOfferPrice) : '');
    }, [computedOfferPrice]);

    const handleOfferPriceChange = useCallback((offerPrice: number) => {
        setLocalOfferPrice(offerPrice > 0 ? String(offerPrice) : '');
        const basePrice = typeof item.unitPrice === 'number' ? item.unitPrice : parseNum(item.unitPrice);
        if (basePrice > 0) {
            const pct = parseFloat(((1 - offerPrice / basePrice) * 100).toFixed(4));
            // offerUnitPrice를 함께 저장 → 계산 시 % 역산 없이 직접 사용 (반올림 오차 방지)
            onUpdate({ discountPct: clamp(pct, 0, 100), offerUnitPrice: offerPrice });
        }
    }, [item.unitPrice, onUpdate]);

    const handleOfferPriceBlur = useCallback(() => {
        setIsEditingOfferPrice(false);
    }, []);

    // 섹션별 배경색 정의
    const sectionBgColors: Record<string, string> = {
        SaaS: 'bg-gray-50',
        Credit: 'bg-gray-50',
        Service: 'bg-gray-50',
        Option: 'bg-gray-50',
        License: 'bg-gray-50',
        ThirdParty: 'bg-gray-50',
        Labor: 'bg-gray-50',
        Tenant: 'bg-gray-50',
    };
    // 구분 선택 목록: 견적서 종류에 맞는 4종만. 지금 행의 구분이 목록 밖이면(종류를 바꾼 경우) 그 구분도 남겨 둔다.
    const sectionOptions = categoryLabels.filter(
        cat => (isOnprem ? ONPREM_SECTIONS : SAAS_SECTIONS).some(s => s === cat.section) || cat.section === item.section
    );
    const divisionListId = `onprem-divisions-${item.id}`;
    const gradeListId = `onprem-grades-${item.id}`;
    // 구축형 인건비 행: 단위 대신 등급, 수량은 M/M(소수 1자리)
    const isLabor = isOnprem && item.section === 'Labor';
    const sectionBg = sectionBgColors[item.section] || 'bg-white';

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 10 : 1,
    };

    return (
        <motion.div
            ref={setNodeRef}
            style={style}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className={`group relative flex rounded-xl border ${sectionBg} transition-colors duration-200 overflow-hidden ${isDragging ? 'shadow-xl ring-2 ring-[var(--forcs-blue)] rotate-1 scale-[1.02] z-50' : 'hover:border-[var(--forcs-blue-light)] hover:-translate-y-0.5'
                } ${isFocused ? 'ring-1 ring-[var(--forcs-blue)] border-[var(--forcs-blue)]' : 'border-[var(--forcs-border)]'}`}
            onClick={onFocus}
        >
            {/* Drag Handle - Always visible with left background */}
            <div
                {...attributes}
                {...listeners}
                className={`flex items-center justify-center px-2.5 bg-gradient-to-r from-gray-100 to-transparent cursor-grab active:cursor-grabbing rounded-l-xl transition-colors hover:from-blue-50 ${isDragging ? 'from-blue-100' : ''}`}
                title="드래그하여 순서 변경"
            >
                <div className={`flex flex-col items-center gap-0.5 transition-colors ${isDragging ? 'text-blue-500' : 'text-gray-300 group-hover:text-gray-400'}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                        <circle cx="9" cy="5" r="2" />
                        <circle cx="9" cy="12" r="2" />
                        <circle cx="9" cy="19" r="2" />
                        <circle cx="15" cy="5" r="2" />
                        <circle cx="15" cy="12" r="2" />
                        <circle cx="15" cy="19" r="2" />
                    </svg>
                </div>
            </div>

            <div className="flex-1 p-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                {/* Row 1: Type & Name */}
                <div className="sm:col-span-12 flex gap-2">
                    <div className="relative">
                        <select
                            className="h-9 appearance-none rounded-lg border border-gray-200 bg-gray-50 pl-3 pr-8 text-xs font-medium outline-none focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] transition-colors cursor-pointer hover:bg-gray-100"
                            value={item.section}
                            onChange={e => onUpdate({ section: e.target.value as QuoteItem['section'] })}
                        >
                            {sectionOptions.map(cat => (
                                <option key={cat.section} value={cat.section}>{cat.label}</option>
                            ))}
                        </select>
                        <div className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-gray-500">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M6 9l6 6 6-6" />
                            </svg>
                        </div>
                    </div>
                    <input
                        className="flex-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium outline-none focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] transition-colors placeholder:text-gray-300"
                        value={item.item}
                        onChange={e => onUpdate({ item: e.target.value })}
                        // 칸보다 긴 이름은 마우스를 올리면 전체가 보인다(행 높이·끌기 정렬은 그대로)
                        title={item.item || undefined}
                        aria-label={`${index + 1}번 항목명`}
                        placeholder="항목명을 입력"
                    />
                    <button
                        onClick={e => {
                            e.stopPropagation();
                            onRemove();
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-gray-500 transition-colors hover:bg-red-50 hover:text-red-600"
                        title="삭제"
                        aria-label={`${index + 1}번 항목 삭제${item.item ? `: ${item.item}` : ''}`}
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M18 6L6 18M6 6l12 12" />
                        </svg>
                    </button>
                </div>

                {/* 구축형 전용: 구분(운영계·개발계)·단위·협의 필요 */}
                {isOnprem && (
                    <div className="sm:col-span-12 flex flex-wrap items-end gap-3" data-testid="onprem-row-fields">
                        <label className="block group/field flex-[1_1_120px] min-w-[120px]">
                            <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                                구분
                            </span>
                            <input
                                className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                                list={divisionListId}
                                value={item.division ?? ''}
                                onChange={e => onUpdate({ division: e.target.value })}
                                placeholder="예: 운영계"
                                aria-label="구분"
                            />
                            <datalist id={divisionListId}>
                                {ONPREM_DIVISIONS.map(d => (
                                    <option key={d} value={d} />
                                ))}
                            </datalist>
                        </label>
                        {isLabor ? (
                            <label className="block group/field flex-[0.8_1_96px] min-w-[96px]">
                                <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                                    등급
                                </span>
                                <input
                                    className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                                    list={gradeListId}
                                    value={item.grade ?? ''}
                                    onChange={e => onUpdate({ grade: e.target.value })}
                                    placeholder="특급·고급·중급·초급"
                                    aria-label="등급"
                                    data-testid="onprem-grade"
                                />
                                <datalist id={gradeListId}>
                                    {ONPREM_GRADES.map(g => (
                                        <option key={g} value={g} />
                                    ))}
                                </datalist>
                            </label>
                        ) : (
                            <label className="block group/field flex-[0.8_1_96px] min-w-[96px]">
                                <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                                    단위
                                </span>
                                <input
                                    className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                                    value={item.unitLabel ?? ''}
                                    onChange={e => onUpdate({ unitLabel: e.target.value })}
                                    placeholder="예: 4Core"
                                    aria-label="단위"
                                />
                            </label>
                        )}
                        <label className="flex h-[34px] cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-600 hover:border-[var(--forcs-blue)]">
                            <input
                                type="checkbox"
                                checked={item.negotiable === true}
                                onChange={e => onUpdate({ negotiable: e.target.checked })}
                            />
                            협의 필요
                            <span className="font-normal text-gray-500">(금액을 합계에서 뺍니다)</span>
                        </label>
                        <label className="block group/field w-full">
                            <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                                비고 칸 (표 오른쪽 끝 열)
                            </span>
                            <AutoGrowTextarea
                                className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-sm outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                                minRows={2}
                                value={item.remark ?? ''}
                                onChange={e => onUpdate({ remark: e.target.value })}
                                placeholder="예: * 이중화 서버 기준"
                                aria-label="비고 칸 (표 오른쪽 끝 열)"
                                data-testid="onprem-remark"
                            />
                        </label>
                    </div>
                )}

                {/* Row 2: Qty, Price, Discount in one row */}
                <div className="sm:col-span-12 flex flex-wrap gap-3">
                    <label className="block group/field flex-[0.7_1_96px] min-w-[96px]">
                        <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                            {isLabor ? 'M/M' : '수량'}
                        </span>
                        {isLabor ? (
                            <MmInput value={item.qty} onChange={qty => onUpdate({ qty })} />
                        ) : (
                        <ThousandsInput
                            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-right text-sm tabular-nums outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                            value={item.qty > 0 ? item.qty : 0}
                            onValueChange={next => {
                                let newQty = typeof next === 'number' ? next : 0;
                                const patch: Partial<QuoteItem> = { qty: newQty };
                                // 충전형 문서: 수량별 자동 단가 조정 + 최대 3,000건 제한
                                if (item.category === '문서 충전') {
                                    if (newQty > 3000) {
                                        newQty = 3000;
                                        patch.qty = 3000;
                                    }
                                    patch.unitPrice = newQty <= 10 ? 1000 : 800;
                                }
                                onUpdate(patch);
                            }}
                            placeholder="0"
                        />
                        )}
                    </label>
                    <label className="block group/field flex-[1.5_1_156px] min-w-[156px]">
                        <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                            단가 (정가)
                        </span>
                        <ThousandsInput
                            allowText
                            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-right text-sm tabular-nums outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                            value={item.unitPrice}
                            onValueChange={next => onUpdate({ unitPrice: next })}
                            placeholder="0"
                        />
                    </label>
                    {showDiscount !== false && (
                    <>
                    {/* 할인단가 입력 → 할인율 자동 역산 */}
                    <label className="block group/field flex-[1.5_1_156px] min-w-[156px]">
                        <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                            할인단가
                        </span>
                        <ThousandsInput
                            className="w-full rounded-lg border border-gray-200 px-2 py-1.5 text-right text-sm tabular-nums outline-none transition-colors bg-gray-50/50 focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)] focus:bg-white"
                            value={isEditingOfferPrice ? parseThousands(localOfferPrice) : computedOfferPrice}
                            onFocus={handleOfferPriceFocus}
                            onValueChange={next => handleOfferPriceChange(typeof next === 'number' ? next : 0)}
                            onBlur={handleOfferPriceBlur}
                            placeholder="0"
                            disabled={typeof item.unitPrice !== 'number' || item.unitPrice <= 0}
                        />
                    </label>
                    {/* 할인율 입력 → 할인단가 자동 계산 */}
                    <label className="block group/field flex-[1.2_1_176px] min-w-[64px]">
                        <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                            할인율
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1">
                                <input
                                    type="text"
                                    // numeric-input-ok: 할인율(%) 0~100 정수, 천 단위 쉼표 없음
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    className="w-10 rounded border border-gray-200 px-1 py-1 text-right text-sm font-semibold outline-none focus:border-[var(--forcs-blue)] focus:ring-1 focus:ring-[var(--forcs-blue)]"
                                    value={item.discountPct != null && item.discountPct > 0 ? String(Math.round(item.discountPct)) : ''}
                                    onChange={e => {
                                        const val = e.target.value.replace(/[^0-9]/g, '');
                                        const num = val ? parseInt(val, 10) : 0;
                                        onUpdate({ discountPct: clamp(num, 0, 100), offerUnitPrice: undefined });
                                    }}
                                    placeholder="0"
                                />
                                <span className="text-xs font-semibold text-gray-500">%</span>
                            </div>
                            <div className="flex gap-0.5">
                                {[30, 60, 100].map(v => (
                                    <button
                                        key={v}
                                        type="button"
                                        className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold transition shrink-0 ${item.discountPct === v
                                            ? 'bg-blue-600 text-white border-blue-600'
                                            : 'bg-white text-gray-500 border-gray-200 hover:border-blue-500 hover:text-blue-500'
                                            }`}
                                        onClick={() => onUpdate({ discountPct: v, offerUnitPrice: undefined })}
                                    >
                                        {v}%
                                    </button>
                                ))}
                            </div>
                        </div>
                    </label>
                    </>
                    )}
                </div>

                {/* Row 3: Notes - Full Width */}
                <div className="sm:col-span-12">
                    <label className="block group/field">
                        <span className="mb-1 block text-[10px] font-medium text-gray-500 transition-colors group-focus-within/field:text-[var(--forcs-blue)]">
                            {/* 구축형은 한 행에 칸이 둘이라 견적서에 찍히는 자리로 이름을 나눈다 */}
                            {isOnprem ? '항목 설명 (항목명 아래)' : '비고'}
                        </span>
                        <RichTextEditor
                            value={item.note || item.notes || ''}
                            onChange={(html) => onUpdate({ notes: html })}
                            placeholder="비고를 입력해 주세요"
                            rows={2}
                        />
                    </label>
                </div>
            </div>
        </motion.div>
    );
};
