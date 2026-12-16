import React, { useId, useRef, useState } from 'react';
import { QuoteItem, QuoteMeta, QuotePreset } from '../../types';
import { withBrandingNotes } from '../../utils/referenceNoteSets';
import { toast } from 'sonner';
import { nf } from '../../utils/formatters';
import { ONPREM_MAINTENANCE_RATES, ONPREM_UPDATE_INCLUDED_RATE } from '../../constants';
import { onpremSettings } from '../../utils/onpremQuote';
import { SEAL_DEFAULT_SIZE, checkSealFile, processSealFile } from '../../utils/sealImage';
import { SealImage } from '../preview/SealImage';
import { Icon, type IconName } from '../common/Icon';
import { useModalDialog } from '../common/useModalDialog';

interface OptionEditorProps {
  meta: QuoteMeta;
  setMeta: React.Dispatch<React.SetStateAction<QuoteMeta>>;
  /** 종류를 바꿀 때 SaaS 참고사항 세트(충전형·구독형)를 고르는 데 쓴다 */
  items: QuoteItem[];
  presets: QuotePreset[];
  actions: {
    savePreset: (name: string) => void;
    applyPreset: (id: string) => void;
    applyPresetAsNew: (id: string) => void;
    deletePreset: (id: string) => void;
  };
  isEditing: boolean;
  openConfirm: (title: string, message: string, onConfirm: () => void, isDestructive?: boolean) => void;
  onTabChange: (tab: 'basic') => void;
  /** 견적서 종류 카드를 눌렀을 때. 맞지 않는 품목이 있으면 App 이 먼저 묻는다. 없으면 바로 바꾼다 */
  onBrandingChange?: (mode: QuoteMeta['brandingMode']) => void;
}

const BRANDING_OPTIONS: Array<{
  id: QuoteMeta['brandingMode'];
  label: string;
  desc: string;
  icon: IconName;
}> = [
    { id: 'default', label: '일반 견적서', desc: '이폼사인 SaaS', icon: 'document' },
    { id: 'public', label: '공공 견적서', desc: '이폼사인 CSAP', icon: 'landmark' },
    { id: 'ai', label: 'AI 견적서', desc: 'AI 초거대 지원과제', icon: 'chip' },
    { id: 'onprem', label: '구축형 견적서', desc: '이폼사인 On-premise', icon: 'server' },
  ];

export const OptionEditor: React.FC<OptionEditorProps> = ({
  meta,
  setMeta,
  items,
  presets,
  actions,
  isEditing,
  openConfirm,
  onTabChange,
  onBrandingChange,
}) => {
  // 직인 업로드 때 흰 배경을 투명하게 할지(기본 켬). 업로드 처리에만 쓰는 선택이라 meta 에 저장하지 않는다
  const [removeSealWhite, setRemoveSealWhite] = useState(true);
  const [loadModal, setLoadModal] = useState<{ isOpen: boolean; presetId: string | null }>({
    isOpen: false,
    presetId: null,
  });

  const handleLoadClick = (id: string) => {
    setLoadModal({ isOpen: true, presetId: id });
  };
  const closeLoadModal = () => setLoadModal({ isOpen: false, presetId: null });
  const loadTitleId = useId();
  const loadNewRef = useRef<HTMLButtonElement>(null);
  const loadModalRef = useModalDialog<HTMLDivElement>({ isOpen: loadModal.isOpen, onClose: closeLoadModal, initialFocusRef: loadNewRef });
  const isOnprem = meta.brandingMode === 'onprem';
  const roundingNoteId = useId();

  const handleLoadConfirm = (mode: 'continue' | 'new') => {
    if (!loadModal.presetId) return;

    if (mode === 'continue') {
      actions.applyPreset(loadModal.presetId);
      toast.success('템플릿을 불러왔습니다.');
    } else {
      actions.applyPresetAsNew(loadModal.presetId);
      toast.success('템플릿으로 새로 작성을 시작합니다.');
    }
    setLoadModal({ isOpen: false, presetId: null });
    onTabChange('basic');
  };

  return (
    <div className="space-y-8">
      {/* Branding Settings */}
      <section className={!isEditing ? 'opacity-60 pointer-events-none' : ''}>
        <h2 className="section-heading mb-4">브랜딩 설정</h2>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {BRANDING_OPTIONS.map(option => (
            <button
              key={option.id}
              type="button"
              data-branding={option.id}
              // 종류를 바꾸면 고치지 않은 참고사항 세트도 그 종류의 세트로 바꾼다(구축형 ↔ SaaS). 고친 문구는 두고 기본 정보 탭에서 경고한다.
              // onBrandingChange(App)가 있으면 맞지 않는 품목 확인창·삭제 되돌리기 무효 처리까지 그쪽이 한다.
              onClick={() => {
                if (meta.brandingMode === option.id) return;
                if (onBrandingChange) onBrandingChange(option.id);
                else setMeta(prev => withBrandingNotes({ ...prev, brandingMode: option.id }, items));
              }}
              aria-pressed={meta.brandingMode === option.id}
              className={`relative flex flex-col items-start rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forcs-focus)] ${meta.brandingMode === option.id
                ? 'border-[var(--forcs-navy)] bg-[var(--forcs-navy-soft)] text-[var(--forcs-navy)]'
                : 'border-[var(--forcs-border)] bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50'
                }`}
            >
              <Icon name={option.icon} className="mb-3" />
              <div className="text-sm font-semibold">{option.label}</div>
              <div className={`mt-0.5 text-xs ${meta.brandingMode === option.id ? 'text-[var(--forcs-navy)]/70' : 'text-gray-500'}`}>{option.desc}</div>

              {meta.brandingMode === option.id && (
                <Icon name="check" className="absolute right-3 top-4 text-[var(--forcs-navy)]" />
              )}
            </button>
          ))}
        </div>
        {meta.brandingMode === 'onprem' && <OnpremMaintenanceSettings meta={meta} setMeta={setMeta} />}
        {meta.brandingMode === 'onprem' && (
          <label className="notes-kr mt-3 flex cursor-pointer items-center justify-between rounded-xl border border-[var(--forcs-border)] bg-white p-5" data-testid="onprem-list-total-toggle">
            <div>
              <span className="text-sm font-semibold text-gray-800">정가 합계 표시</span>
              <p className="text-xs text-gray-500 mt-0.5">
                합계 위에 정가 합계(표준단가 × 수량의 합)와 할인 금액(전체 할인율)을 보입니다. 테넌트(연간)와 협의 필요 항목은 넣지 않습니다.
              </p>
            </div>
            <div className="relative ml-4 shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                aria-label="정가 합계 표시"
                checked={meta.showListPriceTotal === true}
                onChange={(e) => setMeta(prev => ({ ...prev, showListPriceTotal: e.target.checked }))}
              />
              <div className="w-11 h-6 bg-gray-200 rounded-full peer-checked:bg-[var(--forcs-blue)] transition-colors"></div>
              <div className="absolute left-[2px] top-[2px] w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-5"></div>
            </div>
          </label>
        )}
      </section>

      {/* 표시 설정 */}
      <section className={!isEditing ? 'opacity-60 pointer-events-none' : ''}>
        <h2 className="section-heading mb-4">표시 설정</h2>
        <div className="rounded-xl border border-[var(--forcs-border)] bg-white p-5">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <span className="text-sm font-semibold text-gray-800">할인율 컬럼 표시</span>
              <p className="text-xs text-gray-500 mt-0.5">
                견적서에서 할인율 열을 표시합니다. 숨겨도 할인 계산은 그대로 적용됩니다.
              </p>
            </div>
            <div className="relative ml-4 shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={meta.showDiscount !== false}
                onChange={(e) => setMeta(prev => ({ ...prev, showDiscount: e.target.checked }))}
              />
              <div className="w-11 h-6 bg-gray-200 rounded-full peer-checked:bg-[var(--forcs-blue)] transition-colors"></div>
              <div className="absolute left-[2px] top-[2px] w-5 h-5 bg-white rounded-full shadow transition-transform peer-checked:translate-x-5"></div>
            </div>
          </label>

          {/* 끝전 절사 설정 */}
          <div className="mt-5 pt-5 border-t border-gray-100">
            <div className="mb-2">
              <span className="text-sm font-semibold text-gray-800">끝전 절사</span>
              <p className="text-xs text-gray-500 mt-0.5">
                합계 금액을 선택한 단위로 내림합니다.
              </p>
            </div>
            <div className="flex gap-2 mt-2">
              {([
                { id: 0, label: '사용 안 함' },
                { id: 10000, label: '만원' },
                { id: 100000, label: '십만원' },
                { id: 1000000, label: '백만원' },
              ]).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  // 구축형은 끝전 절사를 쓰지 않는다(quoteCalcOptions). 저장값은 그대로 두고 버튼만 막는다
                  disabled={isOnprem}
                  aria-describedby={isOnprem ? roundingNoteId : undefined}
                  onClick={() => setMeta(prev => ({ ...prev, roundingUnit: opt.id }))}
                  aria-pressed={(meta.roundingUnit ?? 0) === opt.id}
                  className={`h-10 flex-1 rounded-lg border px-3 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                    (meta.roundingUnit ?? 0) === opt.id
                      ? 'border-[var(--forcs-navy)] bg-[var(--forcs-navy-soft)] text-[var(--forcs-navy)]'
                      : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50 disabled:hover:bg-white'
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.label}</div>
                </button>
              ))}
            </div>
            {isOnprem && (
              <p id={roundingNoteId} className="mt-2 text-xs font-semibold text-gray-700" data-testid="rounding-onprem-note">
                구축형 견적서에는 끝전 절사가 적용되지 않아 고를 수 없습니다.
              </p>
            )}
            <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
              깎인 금액은 견적서에 &lsquo;단수 절사&rsquo; 항목으로 부가세 아래에 표시되며, 공급가액과 부가세는 절사 전 금액이 그대로 유지됩니다.
              지원사업용 모드와 구축형 견적서에는 적용되지 않습니다.
            </p>
          </div>

          {/* 직인 표시 설정 */}
          <div className="mt-5 pt-5 border-t border-gray-100">
            <div className="mb-2">
              <span className="text-sm font-semibold text-gray-800">직인 표시</span>
              <p className="text-xs text-gray-500 mt-0.5">
                대표이사명 옆 직인 영역의 표시 방식을 선택합니다.
              </p>
            </div>
            <div className="flex gap-2 mt-2">
              {([
                { id: 'hidden' as const, label: '숨김', icon: 'eyeOff' },
                { id: 'omitted' as const, label: '직인 생략', icon: 'penLine' },
                { id: 'stamped' as const, label: '직인 표시', icon: 'stamp' },
              ] satisfies { id: QuoteMeta['sealMode']; label: string; icon: IconName }[]).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMeta(prev => ({ ...prev, sealMode: opt.id }))}
                  aria-pressed={meta.sealMode === opt.id}
                  className={`flex flex-1 flex-col items-center gap-1 rounded-lg border px-3 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--forcs-focus)] ${
                    meta.sealMode === opt.id
                      ? 'border-[var(--forcs-navy)] bg-[var(--forcs-navy-soft)] text-[var(--forcs-navy)]'
                      : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  <Icon name={opt.icon} />
                  <div className="text-xs font-semibold">{opt.label}</div>
                </button>
              ))}
            </div>

            {meta.brandingMode === 'onprem' && meta.sealMode !== 'stamped' && (
              <p className="mt-2 text-[11px] leading-relaxed text-gray-500" data-testid="seal-omit-guide">
                구축형 견적서는 숨김이나 직인 생략을 고르면 대표이사명 뒤에 「(인)」과 점선 네모의 「직인 생략」 표시가 나옵니다.
              </p>
            )}

            {/* 직인 이미지 업로드 (직인 표시 모드일 때만) */}
            {meta.sealMode === 'stamped' && (
              <div className="mt-3 rounded-lg border border-dashed border-[var(--forcs-navy-line)] bg-gray-50 p-3">
                {meta.sealImage ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="rounded-lg border border-[var(--forcs-border)] bg-white p-1">
                        <SealImage src={meta.sealImage} boxHeight={meta.sealSize ?? SEAL_DEFAULT_SIZE} alt="직인 미리보기" className="block" />
                      </div>
                      <div className="flex-1">
                        <p className="text-xs font-semibold text-gray-700">직인 이미지 등록됨</p>
                        <p className="text-[11px] text-gray-500 mt-0.5">크기는 직인 높이입니다. 가로는 이미지 비율대로 맞춥니다</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setMeta(prev => ({ ...prev, sealImage: undefined, sealSize: undefined, sealOffsetX: undefined, sealOffsetY: undefined }))}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                      >
                        삭제
                      </button>
                    </div>
                    {/* 크기/위치 조절 */}
                    <div className="grid grid-cols-3 gap-3 pt-3 border-t border-[var(--forcs-border)]">
                      <label className="block">
                        <span className="text-[11px] font-semibold text-gray-600 block mb-1">크기 ({meta.sealSize ?? 48}px)</span>
                        <input type="range" min={20} max={120} step={2} value={meta.sealSize ?? 48}
                          onChange={(e) => setMeta(prev => ({ ...prev, sealSize: Number(e.target.value) }))}
                          className="w-full accent-[var(--forcs-navy)]" />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-gray-600 block mb-1">가로 ({meta.sealOffsetX ?? 0}px)</span>
                        <input type="range" min={-40} max={40} step={1} value={meta.sealOffsetX ?? 0}
                          onChange={(e) => setMeta(prev => ({ ...prev, sealOffsetX: Number(e.target.value) }))}
                          className="w-full accent-[var(--forcs-navy)]" />
                      </label>
                      <label className="block">
                        <span className="text-[11px] font-semibold text-gray-600 block mb-1">세로 ({meta.sealOffsetY ?? 0}px)</span>
                        <input type="range" min={-40} max={40} step={1} value={meta.sealOffsetY ?? 0}
                          onChange={(e) => setMeta(prev => ({ ...prev, sealOffsetY: Number(e.target.value) }))}
                          className="w-full accent-[var(--forcs-navy)]" />
                      </label>
                    </div>
                  </div>
                ) : (
                  <label className="flex flex-col items-center gap-2 cursor-pointer py-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--forcs-navy-soft)] text-[var(--forcs-navy)]">
                      <Icon name="upload" size={20} />
                    </div>
                    <span className="text-xs font-semibold text-[var(--forcs-navy)]">직인 이미지 업로드</span>
                    {/* 직인은 올린 이미지로만 보인다. 올리기 전에는 견적서에 대표이사 이름만 나온다 */}
                    <span className="text-xs text-gray-600 text-center" data-testid="seal-upload-hint">
                      직인 이미지를 올리면 견적서에 표시됩니다. 올리기 전에는 대표이사 이름만 나옵니다.
                    </span>
                    <span className="text-[11px] text-gray-500">PNG·JPG·WebP · 10MB 이하 · 큰 이미지는 자동으로 줄입니다</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const input = e.currentTarget;
                        const file = input.files?.[0];
                        input.value = ''; // 같은 파일을 다시 올릴 수 있게
                        if (!file) return;
                        const problem = checkSealFile(file);
                        if (problem) { toast.error(problem); return; }
                        try {
                          // 브라우저 안에서만 처리: 긴 변 512px 로 줄이고, 흰 배경 지우기(선택), 바깥 투명 여백 자르기
                          const seal = await processSealFile(file, { removeWhite: removeSealWhite });
                          setMeta(prev => ({ ...prev, sealImage: seal.dataUrl }));
                          toast.success('직인 이미지가 등록되었습니다.');
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : '직인 이미지를 처리하지 못했습니다.');
                        }
                      }}
                    />
                  </label>
                )}
                {!meta.sealImage && (
                  <label className="mt-2 flex items-center justify-center gap-2 text-xs text-gray-600 cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--forcs-navy)]"
                      data-testid="seal-remove-white"
                      checked={removeSealWhite}
                      onChange={(e) => setRemoveSealWhite(e.target.checked)}
                    />
                    흰 배경 지우기 (스캔·사진 직인용, 인주색은 그대로 둡니다)
                  </label>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Presets */}
      <section className={!isEditing ? 'opacity-60 pointer-events-none' : ''}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="section-heading mb-0">견적 템플릿</h2>
          <span className="text-xs text-[color:var(--forcs-text-muted)]">
            자주 쓰는 견적 양식을 템플릿으로 저장하고 시작할 때 불러오세요.
          </span>
        </div>

        <div className="rounded-xl border border-[var(--forcs-border)] bg-white p-5">
          <div className="space-y-3">
            {presets.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-gray-500">
                <Icon name="save" className="mb-2" />
                <p className="text-sm mb-3">저장된 템플릿이 없습니다.</p>
                <button
                  onClick={() => onTabChange('basic')}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  기본 정보 입력하러 가기
                  <Icon name="arrowRight" />
                </button>
              </div>
            ) : (
              presets.map(preset => (
                <div
                  key={preset.id}
                  onClick={() => handleLoadClick(preset.id)}
                  className="group relative flex cursor-pointer items-center justify-between rounded-xl border border-[var(--forcs-border)] bg-white p-4 transition-colors hover:border-[var(--forcs-navy)]"
                >
                  <div className="flex-1 min-w-0 mr-4">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="font-semibold text-[var(--forcs-text)] truncate" title={preset.name}>
                        {preset.name}
                      </span>
                      <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500">
                        {new Date(preset.createdAt).toLocaleDateString('ko-KR')}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs text-[color:var(--forcs-text-muted)]">
                      <span>항목 {preset.items.length}건</span>
                      <span className="w-px h-3 bg-gray-300"></span>
                      <span>
                        {preset.summary
                          ? `${nf.format(preset.summary.grand)}원`
                          : '금액 정보 없음'}
                      </span>
                      <span className="w-px h-3 bg-gray-300"></span>
                      <span>{preset.meta.customerName || '고객사 미지정'}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 opacity-0 transition-opacity group-hover:opacity-100">
                    <button
                      className="inline-flex h-8 items-center rounded-lg bg-[var(--forcs-navy)] px-3 text-xs font-semibold text-white hover:bg-[var(--forcs-navy-dark)] transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleLoadClick(preset.id);
                      }}
                    >
                      불러오기
                    </button>
                    <button
                      className="inline-flex h-8 items-center rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        openConfirm(
                          '템플릿 삭제',
                          '정말 이 템플릿을 삭제하시겠습니까?',
                          () => {
                            actions.deletePreset(preset.id);
                            toast.success('템플릿이 삭제되었습니다.');
                          },
                          true
                        );
                      }}
                    >
                      삭제
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Load Option Modal */}
      {loadModal.isOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40"
          onMouseDown={e => {
            if (e.target === e.currentTarget) closeLoadModal();
          }}
        >
          <div
            ref={loadModalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={loadTitleId}
            data-testid="preset-load-modal"
            className="editor-kr w-full max-w-md bg-white rounded-xl shadow-xl p-6"
          >
            <h3 id={loadTitleId} className="text-lg font-semibold text-gray-900 mb-2">템플릿 불러오기</h3>
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              선택한 템플릿을 어떻게 불러오시겠습니까?
            </p>

            <div className="grid grid-cols-1 gap-3">
              <button
                ref={loadNewRef}
                type="button"
                onClick={() => handleLoadConfirm('new')}
                className="flex items-center gap-3 rounded-xl border border-[var(--forcs-navy)] bg-[var(--forcs-navy-soft)] p-4 text-left transition-colors hover:bg-navy-200"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--forcs-navy)] text-white">
                  <Icon name="filePlus" />
                </div>
                <div>
                  <div className="font-semibold text-[var(--forcs-blue)]">새로 작성하기</div>
                  <div className="text-xs text-[var(--forcs-blue)] opacity-80">
                    항목과 정보만 가져오고, 날짜와 번호는 새로 생성합니다.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleLoadConfirm('continue')}
                className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white p-4 text-left transition-colors hover:bg-gray-50"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500">
                  <Icon name="document" />
                </div>
                <div>
                  <div className="font-semibold text-gray-900">이어서 작성하기</div>
                  <div className="text-xs text-gray-500">
                    저장된 시점의 모든 내용(날짜, 번호 포함)을 그대로 불러옵니다.
                  </div>
                </div>
              </button>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={closeLoadModal}
                className="inline-flex h-8 items-center rounded-lg px-3 text-sm font-semibold text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors"
              >
                취소
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * 구축형 견적서의 유지보수 설정(견적 단위). 요율·무상 기간은 참고사항의 {유지보수요율}·{무상유지보수기간} 자리에 들어간다.
 * 요율이 20%(업데이트 포함)면 유지보수 기본 문구가 「업데이트·기능 추가 희망 시 … 연 20% 적용」 문장으로 보인다(buildOnpremNoteVars).
 * 옛 문구·사용자 문구의 {연간유지보수비}(라이선스 구분 공급가 × 요율)는 계속 바뀐다. 견적 합계에는 넣지 않는다.
 */
const OnpremMaintenanceSettings: React.FC<{
  meta: QuoteMeta;
  setMeta: React.Dispatch<React.SetStateAction<QuoteMeta>>;
}> = ({ meta, setMeta }) => {
  const { maintenanceRate, freeMaintenanceMonths } = onpremSettings(meta);
  const isPreset = ONPREM_MAINTENANCE_RATES.includes(maintenanceRate);
  const [customOpen, setCustomOpen] = useState(!isPreset);
  const showCustom = customOpen || !isPreset;
  const chip = (active: boolean) =>
    `h-9 rounded-lg border px-3 text-sm font-semibold transition-colors ${
      active
        ? 'border-[var(--forcs-navy)] bg-[var(--forcs-navy-soft)] text-[var(--forcs-navy)]'
        : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
    }`;
  const toInt = (raw: string, max: number): number => {
    const n = Number(raw.replace(/[^0-9]/g, '') || '0');
    return Math.max(0, Math.min(max, Number.isFinite(n) ? n : 0));
  };
  return (
    <div className="notes-kr mt-4 rounded-xl border border-[var(--forcs-border)] bg-white p-5" data-testid="onprem-maintenance">
      <span className="text-sm font-semibold text-gray-800">구축형 유지보수</span>
      <p className="text-xs text-gray-500 mt-0.5">
        참고사항의 유지보수 문구에 들어갑니다. 20%를 고르면 업데이트·기능 추가를 포함한 문장으로 바뀝니다.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="유상 유지보수 요율">
        {ONPREM_MAINTENANCE_RATES.map(rate => (
          <button
            key={rate}
            type="button"
            className={chip(!showCustom && maintenanceRate === rate)}
            onClick={() => {
              setCustomOpen(false);
              setMeta(prev => ({ ...prev, maintenanceRate: rate }));
            }}
          >
            {rate === ONPREM_UPDATE_INCLUDED_RATE ? `${rate}% (업데이트 포함)` : `${rate}%`}
          </button>
        ))}
        <button type="button" className={chip(showCustom)} onClick={() => setCustomOpen(true)}>
          직접 입력
        </button>
        {showCustom && (
          <label className="flex items-center gap-1.5 text-sm text-gray-700">
            <input
              type="text"
              // numeric-input-ok: 유지보수 요율(%) 0~100 정수, 천 단위 쉼표 없음
              inputMode="numeric"
              aria-label="유지보수 요율 직접 입력(%)"
              className="input-field w-20 text-right"
              value={String(maintenanceRate)}
              onFocus={e => e.target.select()}
              onChange={e => {
                const rate = toInt(e.target.value, 100);
                setMeta(prev => ({ ...prev, maintenanceRate: rate }));
              }}
            />
            %
          </label>
        )}
      </div>
      <label className="mt-4 flex flex-wrap items-center gap-2 text-sm text-gray-700">
        <span className="font-semibold text-gray-800">무상 유지보수 기간</span>
        <span>검수 후</span>
        <input
          type="text"
          // numeric-input-ok: 개월 수 0~120 정수, 천 단위 쉼표 없음
          inputMode="numeric"
          aria-label="무상 유지보수 기간(개월)"
          className="input-field w-20 text-right"
          value={String(freeMaintenanceMonths)}
          onFocus={e => e.target.select()}
          onChange={e => {
            const months = toInt(e.target.value, 120);
            setMeta(prev => ({ ...prev, freeMaintenanceMonths: months }));
          }}
        />
        <span>개월</span>
      </label>
    </div>
  );
};
