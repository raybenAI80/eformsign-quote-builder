import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { Toaster, toast } from 'sonner';

import { useQuote, calculateQuote, getLocalToday, normalizeItems, onpremMetaDefaults, quoteCalcOptions } from './hooks/useQuote';
import { useSavedQuotes } from './hooks/useSavedQuotes';
import { SAVE_FULL_MESSAGE, SAVE_STORAGE_FAIL_MESSAGE, MUTATE_STORAGE_FAIL_MESSAGE, shortenName } from './utils/savedQuotesStorage';
import { mergeCategoryLabels, type CategoryLabel } from './constants';
import { exportToImage, exportToPdf, exportMergedPdf, estimatePdfFitScale } from './utils/exportPdf';
import { readPdfLayout, writePdfLayout, type PdfLayout } from './utils/pdfLayoutPref';
import { measureFlowPaper, paginate } from './components/preview/pagination';
import type { PdfLayoutInfo } from './components/PdfSaveMenu';
import { buildPdfTitle, buildPdfKeywords } from './utils/pdfMetadata';
import { UsageNotice } from './components/common/UsageNotice';

// Layout & Editors
import { MainLayout } from './components/layout/MainLayout';
import { StepBar, TabId } from './components/layout/StepBar';
import { QuoteSnapshot, QuoteMeta, QuoteItem, SavedQuote } from './types';
import { Header } from './components/Header';
import SavedQuotesPanel from './components/SavedQuotesPanel';
import { PreviewPanel } from './components/PreviewPanel';
import { BasicInfoEditor } from './components/editors/BasicInfoEditor';
import { ItemEditor } from './components/editors/ItemEditor';
import { OptionEditor } from './components/editors/OptionEditor';
import { HistoryEditor } from './components/editors/HistoryEditor';
import { ConfirmModal } from './components/ConfirmModal';
import { NotesMismatchModal } from './components/NotesMismatchModal';
import { findMismatchedNotes, notePlanType } from './utils/planType';
import { OnboardingTour, hasCompletedOnboarding, resetOnboarding } from './components/OnboardingTour';

// Auth
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { restoreCustomerPlaceholders } from './utils/referenceNotes';
import { migrateLegacyOnpremNotes, withBrandingNotes } from './utils/referenceNoteSets';
import { ProtectedRoute } from './components/auth/ProtectedRoute';

/** 참고사항이 없으면(옛 저장본) 그대로 두고, 있으면 옛 유지보수 기본 문구만 바꾼다. */
const migrateNotes = (notes: string[] | undefined): string[] | undefined => (notes ? migrateLegacyOnpremNotes(notes) : notes);

function QuoteBuilder() {
  const { user } = useAuth();
  const { meta, items, calculation, presets, history, categoryLabels, actions } = useQuote();
  const { savedQuotes, saveQuote, removeSavedQuote, getSavedQuote } = useSavedQuotes();
  const [activeTab, setActiveTab] = useState<TabId>('options');
  const [showPreview, setShowPreview] = useState(true);
  const [previewSnapshot, setPreviewSnapshot] = useState<QuoteSnapshot | null>(null);
  // 미리보기에 보일 meta. 기록 미리보기는 저장 당시 meta 를 쓰되, 견적서 종류와 어긋난 고치지 않은 참고사항 세트는 맞춰서 보인다.
  const shownMeta = useMemo(
    () => (previewSnapshot ? withBrandingNotes(previewSnapshot.meta, previewSnapshot.items) : meta),
    [previewSnapshot, meta]
  );
  const [showSavedPanel, setShowSavedPanel] = useState(false);
  const [mergeRenderData, setMergeRenderData] = useState<{ meta: QuoteMeta; items: QuoteItem[]; categoryLabels?: CategoryLabel[] } | null>(null);
  const [isMerging, setIsMerging] = useState(false);
  // PDF 저장 방식: 마지막으로 고른 방식을 사용자 기기에 기억한다 (기본 = A4 한 장에 맞춤)
  const [pdfLayout, setPdfLayout] = useState<PdfLayout>(readPdfLayout);

  // Onboarding Tour State
  const [runTour, setRunTour] = useState(false);

  // 첫 방문 시 자동으로 투어 시작
  useEffect(() => {
    // 약간의 딜레이를 주어 UI가 렌더링된 후 투어 시작
    const timer = setTimeout(() => {
      if (!hasCompletedOnboarding()) {
        setRunTour(true);
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, []);

  const handleStartTour = useCallback(() => {
    resetOnboarding();
    setRunTour(true);
  }, []);

  const handleTourComplete = useCallback(() => {
    setRunTour(false);
  }, []);

  // 로그인 시 사용자 정보로 영업 담당자 정보 자동 입력
  useEffect(() => {
    if (user) {
      const userName = user.user_metadata?.full_name || user.user_metadata?.name || '';
      const userEmail = user.email || '';

      // 영업 담당자 이름이 비어있으면 자동 입력
      if (!meta.contactName && userName) {
        actions.setMeta((prev: typeof meta) => ({ ...prev, contactName: userName }));
      }

      // 영업 담당자 이메일이 비어있으면 자동 입력
      if (!meta.contactEmail && userEmail) {
        // 이메일에서 @forcs.com 도메인 제거하여 로컬 부분만 저장
        const emailLocal = userEmail.replace('@forcs.com', '');
        actions.setMeta((prev: typeof meta) => ({ ...prev, contactEmail: emailLocal }));
      }
    }
  }, [user]); // user 변경 시에만 실행 (meta, actions는 의존성에서 제외하여 무한 루프 방지)

  // Confirm Modal State
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDestructive?: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { },
  });

  const closeConfirmModal = useCallback(() => {
    setConfirmModal(prev => ({ ...prev, isOpen: false }));
  }, []);

  const openConfirm = useCallback(
    (title: string, message: string, onConfirm: () => void, isDestructive = false) => {
      setConfirmModal({
        isOpen: true,
        title,
        message,
        onConfirm: () => {
          onConfirm();
          closeConfirmModal();
        },
        isDestructive,
      });
    },
    [closeConfirmModal]
  );

  const validation = useMemo(() => {
    const metaErrors: string[] = [];
    if (!meta.quoteDate) metaErrors.push('[견적 정보] 견적 일자를 입력해 주세요.');
    if (!meta.contactInitials || meta.contactInitials.trim().length < 2) metaErrors.push('[견적 정보] 담당자 이니셜을 2자 이상 입력해 주세요.');
    if (!meta.issueSequence) metaErrors.push('[견적 정보] 발행 순번을 입력해 주세요.');
    if (!meta.customerName?.trim()) metaErrors.push('[고객사] 고객사명을 입력해 주세요.');
    if (!meta.customerManager?.trim()) metaErrors.push('[고객사] 고객사 담당자를 입력해 주세요.');
    if (meta.brandingMode === 'onprem' && !meta.projectName?.trim()) metaErrors.push('[견적 정보] 구축형 견적서의 프로젝트명을 입력해 주세요.');
    if (!meta.contactName?.trim()) metaErrors.push('[영업 담당자 정보] 영업 담당자 이름을 입력해 주세요.');
    if (!meta.contactEmail?.trim()) metaErrors.push('[영업 담당자 정보] 이메일을 입력해 주세요.');
    if (!meta.contactMobile?.trim()) metaErrors.push('[영업 담당자 정보] 휴대전화 번호를 입력해 주세요.');
    if (!meta.contactDirect?.trim()) metaErrors.push('[영업 담당자 정보] 직통 번호를 입력해 주세요.');

    const itemErrors: string[] = [];
    if (items.length === 0) itemErrors.push('[항목 탭] 항목을 1개 이상 추가해 주세요.');
    items.forEach((it, idx) => {
      if (!it.item?.trim()) itemErrors.push(`[항목 탭] 항목명 누락: ${idx + 1}행`);
      if (!it.qty || it.qty <= 0) itemErrors.push(`[항목 탭] 수량이 0 이하: ${idx + 1}행`);
      if (it.unitPrice == null || it.unitPrice < 0) itemErrors.push(`[항목 탭] 단가가 비었습니다: ${idx + 1}행`);
    });

    const optionErrors: string[] = [];
    if (!meta.brandingMode) optionErrors.push('[옵션 탭] 브랜딩 모드를 선택해 주세요.');

    const ok = metaErrors.length === 0 && itemErrors.length === 0 && optionErrors.length === 0;
    return { ok, metaErrors, itemErrors, optionErrors };
  }, [meta, items]);

  const stepStates: Record<TabId, 'ok' | 'pending' | 'error'> = {
    basic: validation.metaErrors.length > 0 ? 'error' : validation.metaErrors.length === 0 ? 'ok' : 'pending',
    items: validation.itemErrors.length > 0 ? 'error' : validation.itemErrors.length === 0 && items.length > 0 ? 'ok' : 'pending',
    options: validation.optionErrors.length > 0 ? 'error' : 'ok',
    history: history.length > 0 ? 'ok' : 'pending',
  };

  const ensureValid = useCallback(() => {
    if (validation.ok) return true;
    const msg = validation.metaErrors[0] || validation.itemErrors[0] || validation.optionErrors[0] || '필수 항목을 모두 입력해 주세요.';
    toast.error(msg);
    return false;
  }, [validation]);

  // PDF·PNG 저장 직전 확인: 참고사항에 요금제와 맞지 않는 문장이 있으면 한 번 묻는다 (저장을 막지 않는다).
  const planType = useMemo(() => notePlanType(items, meta.brandingMode), [items, meta.brandingMode]);
  const notesMismatches = useMemo(() => findMismatchedNotes(meta.referenceNotes, planType), [meta.referenceNotes, planType]);
  const [pendingExport, setPendingExport] = useState<(() => void | Promise<void>) | null>(null);

  const withNotesCheck = useCallback(
    (run: () => void | Promise<void>) => {
      // 필수 항목이 비어 있으면 원래대로 오류 안내가 먼저 나가도록 곧바로 실행한다
      if (notesMismatches.length === 0 || !validation.ok) return run();
      setPendingExport(() => run);
    },
    [notesMismatches, validation.ok]
  );

  const handleNotesModalFix = useCallback(() => {
    setPendingExport(null);
    setActiveTab('basic');
    // 참고사항 칸은 '기본' 탭에 있다. 탭이 그려진 뒤 그 카드로 이동하고 포커스를 둔다.
    const go = (tries: number) => {
      const card = document.getElementById('reference-notes-card');
      if (card) {
        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
        card.focus({ preventScroll: true });
      } else if (tries > 0) {
        setTimeout(() => go(tries - 1), 50);
      }
    };
    requestAnimationFrame(() => go(10));
  }, []);

  const handleNotesModalSaveAnyway = useCallback(() => {
    const run = pendingExport;
    setPendingExport(null);
    if (run) void run();
  }, [pendingExport]);

  // 브라우저 인쇄(Ctrl+P): index.css 의 @media print 가 화면 밖 견적서 사본을 A4 세로로 줄여 찍는다.
  // "한 장" 저장 방식에서 내용이 A4 한 쪽보다 길면 PDF 저장과 같이 한 쪽에 들어가도록 줄임 비율을 더 낮춘다.
  useEffect(() => {
    const PX_PER_MM = 96 / 25.4;
    const root = document.documentElement;
    const onBeforePrint = () => {
      const paper = document.querySelector<HTMLElement>('#pdf-preview-panel .qd-paper');
      const paged = !!document.getElementById('pdf-pages-panel');
      if (!paper || paged) { root.style.removeProperty('--qd-print-zoom'); return; }
      const widthMm = paper.offsetWidth / PX_PER_MM;
      const heightMm = paper.offsetHeight / PX_PER_MM;
      const zoom = Math.min(210 / widthMm, 297 / heightMm) * 0.999;
      root.style.setProperty('--qd-print-zoom', String(zoom));
    };
    const onAfterPrint = () => root.style.removeProperty('--qd-print-zoom');
    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);
    return () => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);
    };
  }, []);

  // PDF·PNG 저장이 같은 파일 이름(확장자 제외)을 쓴다.
  const buildExportFilename = () => {
    const sanitize = (str: string) => str.replace(/[\/\\:*?"<>|]/g, '_').trim();
    const typeLabel = meta.brandingMode === 'public' ? '공공용' : meta.brandingMode === 'onprem' ? '구축형' : '일반용';
    return `이폼사인_${typeLabel} 견적서_${sanitize(meta.customerName)}_${sanitize(meta.quoteDate)}_${sanitize(meta.contactName)}`;
  };

  const exportImageNow = async () => {
    if (!ensureValid()) return;
    // PNG 는 PDF 저장 방식과 무관하게 항상 한 장 이미지다. 여러 쪽 미리보기에는 #preview-panel 이 없으므로 PDF 용 화면 밖 한 장 사본이 잡힌다.
    // 미리보기를 끄면 #preview-panel 이 display:none 이라 캡처할 수 없다 — PDF 용 화면 밖 사본(같은 내용, 같은 297mm 폭)을 쓴다.
    const visible = (document.getElementById('preview-panel')?.offsetWidth ?? 0) > 0;
    await exportToImage(visible ? 'preview-panel' : 'pdf-preview-panel', buildExportFilename());
  };

  const runPdfExport = async (layout: PdfLayout) => {
    if (!ensureValid()) return;
    const filename = buildExportFilename();
    await exportToPdf(
      layout === 'paged' ? 'pdf-pages-panel' : 'pdf-preview-panel',
      filename,
      { title: buildPdfTitle(meta), keywords: buildPdfKeywords(meta) },
      layout
    );
  };

  // PDF 본 버튼: 기억된 방식으로 저장
  const handleExportPdf = () => withNotesCheck(() => runPdfExport(pdfLayout));

  // 저장 방식 메뉴 항목: 그 방식으로 저장하고 기본값으로 기억
  const exportPdfAsNow = async (layout: PdfLayout) => {
    const changed = layout !== pdfLayout;
    setPdfLayout(layout);
    writePdfLayout(layout);
    if (changed && layout === 'paged') {
      // 여러 쪽 렌더(숨김 패널)가 그려지고 쪽 나눔 측정이 끝날 때까지 기다린다 (프레임 2번, 안전 상한 400ms)
      await Promise.race([
        new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
        new Promise<void>(resolve => setTimeout(resolve, 400)),
      ]);
    }
    await runPdfExport(layout);
  };

  const handleExportImage = () => withNotesCheck(exportImageNow);
  const handleExportPdfAs = (layout: PdfLayout) => withNotesCheck(() => exportPdfAsNow(layout));

  // 메뉴를 열 때 숨김 한 장 용지를 재서 쪽 수·글자 비율을 구한다
  const getPdfLayoutInfo = useCallback((): PdfLayoutInfo | null => {
    const paper = document.querySelector<HTMLElement>('#pdf-preview-panel .qd-paper');
    if (!paper) return null;
    const m = measureFlowPaper(paper);
    if (!m) return null;
    return {
      itemCount: m.rows.filter(r => r.kind === 'item').length,
      fitPct: Math.round(estimatePdfFitScale(paper.offsetWidth, paper.offsetHeight) * 100),
      pagedPages: paginate(m).length,
    };
  }, []);

  const handleSaveCurrentQuote = useCallback(
    (name: string) => {
      const summary = {
        msrpSum: calculation.msrpSum,
        offerSum: calculation.offerSum,
        grand: calculation.grand,
      };
      const result = saveQuote(name, meta, items, summary, categoryLabels);
      if (!result.ok) {
        toast.error(result.reason === 'full' ? SAVE_FULL_MESSAGE : SAVE_STORAGE_FAIL_MESSAGE);
        return false;
      }
      toast.success(`"${shortenName(result.name)}" 견적서가 저장되었습니다.`);
      return true;
    },
    [meta, items, calculation, categoryLabels, saveQuote]
  );

  const handleDeleteSavedQuote = useCallback(
    (id: string) => {
      const result = removeSavedQuote(id);
      if (!result.ok) toast.error(MUTATE_STORAGE_FAIL_MESSAGE);
    },
    [removeSavedQuote]
  );

  const handleLoadSavedQuote = useCallback(
    (quote: SavedQuote) => {
      // Notes saved by the old editor may have the customer name baked in; restore the placeholder.
      // 견적서 종류와 어긋난, 고치지 않은 참고사항 세트(예: 구축형인데 충전형 문구)는 그 종류의 세트로 바꾼다.
      actions.setMeta(() =>
        withBrandingNotes(
          {
            ...quote.meta,
            ...onpremMetaDefaults(quote.meta),
            // PR #29 의 옛 유지보수 기본 문구와 글자 그대로 같은 줄만 지금 기본 문구로 바꾼다(앱 로드 복원·템플릿·기록과 같은 규칙)
            referenceNotes: migrateNotes(
              restoreCustomerPlaceholders(quote.meta.referenceNotes, quote.meta.customerName) ?? quote.meta.referenceNotes
            ),
          },
          quote.items
        )
      );
      actions.setItems(normalizeItems(quote.items));
      // 저장 당시의 구분 이름을 되돌린다(새 구분은 기본 이름으로 채운다). 이 필드가 없는 옛 저장본은 현재 화면의 구분 이름을 그대로 둔다.
      if (quote.categoryLabels) actions.setCategoryLabels(mergeCategoryLabels(quote.categoryLabels));
      setShowSavedPanel(false);
      toast.success(`"${shortenName(quote.name)}" 견적서를 불러왔습니다. 미리보기가 업데이트되었습니다.`);
    },
    [actions]
  );

  const handleMergeExport = useCallback(
    async (selected: SavedQuote[]): Promise<boolean> => {
      setIsMerging(true);
      try {
        const dateStr = getLocalToday();
        const filename = `이폼사인_병합견적서_${selected.length}건_${dateStr}`;
        const ok = await exportMergedPdf(
          selected.map(q => ({ name: q.name, meta: withBrandingNotes(q.meta, q.items), items: q.items, categoryLabels: q.categoryLabels })),
          filename,
          setMergeRenderData,
          'pdf-merge-panel',
          pdfLayout
        );
        if (ok) setShowSavedPanel(false);
        return ok;
      } finally {
        setIsMerging(false);
      }
    },
    [pdfLayout]
  );

  const handleReset = () => {
    openConfirm(
      '견적 초기화',
      '고객사 정보와 견적 항목이 초기화되고 견적일자는 오늘 날짜로 바뀝니다. 담당자 이니셜과 영업 담당자 정보는 유지됩니다. 계속할까요?',
      () => {
        actions.resetQuote();
        toast.success('견적이 초기화되었습니다.');
      },
      true
    );
  };

  const renderWorkspace = () => {
    switch (activeTab) {
      case 'basic':
        return <BasicInfoEditor meta={meta} items={items} setMeta={actions.setMeta} isEditing={true} />;
      case 'items':
        return (
          <ItemEditor
            items={items}
            calculation={calculation}
            categoryLabels={categoryLabels}
            actions={actions}
            openConfirm={openConfirm}
            isEditing={true}
            showDiscount={meta.showDiscount}
            sector={meta.sector}
            isOnprem={meta.brandingMode === 'onprem'}
            sectionNotes={meta.onpremSectionNotes}
            onSectionNotesChange={(section, text) =>
              actions.setMeta(prev => ({ ...prev, onpremSectionNotes: { ...prev.onpremSectionNotes, [section]: text } }))
            }
            onSectorChange={(s) => actions.setMeta(prev => ({ ...prev, sector: s }))}
            subsidyRate={meta.subsidyRate}
            onSubsidyRateChange={(rate) => actions.setMeta(prev => ({ ...prev, subsidyRate: rate }))}
          />
        );
      case 'options':
        return (
          <OptionEditor
            meta={meta}
            setMeta={actions.setMeta}
            items={items}
            presets={presets}
            actions={actions}
            isEditing={true}
            openConfirm={openConfirm}
            onTabChange={setActiveTab}
          />
        );
      case 'history':
        return (
          <HistoryEditor
            history={history}
            presets={presets}
            actions={actions}
            openConfirm={openConfirm}
            onPreview={setPreviewSnapshot}
            previewId={previewSnapshot?.id}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <Toaster position="bottom-right" toastOptions={{ className: "editor-kr", style: { borderRadius: 12, borderColor: "var(--forcs-border)", color: "var(--forcs-text)" } }} />

      <MainLayout
        showPreview={showPreview}
        onTogglePreview={() => setShowPreview(!showPreview)}
        sidebar={null}
        header={
          <Header
            onExportImage={handleExportImage}
            onExportPdf={handleExportPdf}
            onExportPdfAs={handleExportPdfAs}
            pdfLayout={pdfLayout}
            getPdfLayoutInfo={getPdfLayoutInfo}
            onReset={handleReset}
            showPreview={showPreview}
            onTogglePreview={() => setShowPreview(!showPreview)}
            onStartTour={handleStartTour}
            savedQuotesCount={savedQuotes.length}
            onOpenSavedQuotes={() => setShowSavedPanel(true)}
          />
        }
        workspace={
          <div className="space-y-6" data-tour="workspace">
            <StepBar
              activeTab={activeTab}
              onTabChange={setActiveTab}
              itemsCount={items.length}
              historyCount={history.length}
              stepStates={stepStates}
            />

            {renderWorkspace()}

            <UsageNotice />
          </div>
        }
        preview={
          <div data-tour="preview-panel">
            <PreviewPanel
              meta={shownMeta}
              calculation={
                previewSnapshot
                  ? calculateQuote(previewSnapshot.items, previewSnapshot.meta.vatRate, quoteCalcOptions(previewSnapshot.meta))
                  : calculation
              }
              categoryLabels={categoryLabels}
              showPolicies={true}
              pageMode={pdfLayout}
            />
          </div>
        }
      />

      {/* Onboarding Tour */}
      <OnboardingTour
        run={runTour}
        onComplete={handleTourComplete}
        onTabChange={(tab: string) => setActiveTab(tab as TabId)}
      />

      {/* Hidden container for PDF export - always rendered with proper dimensions */}
      <div
        id="pdf-export-container"
        style={{
          position: 'fixed',
          left: '-9999px',
          top: 0,
          width: '297mm',
          height: 'auto',
          pointerEvents: 'none',
          overflow: 'visible',
        }}
      >
        <div id="pdf-preview-panel" style={{ width: '297mm' }}>
          <PreviewPanel
            meta={shownMeta}
            calculation={
              previewSnapshot
                ? calculateQuote(previewSnapshot.items, previewSnapshot.meta.vatRate, quoteCalcOptions(previewSnapshot.meta))
                : calculation
            }
            categoryLabels={categoryLabels}
            showPolicies={true}
          />
        </div>
        {/* 여러 쪽 저장용: 쪽 용지(.qd-page)를 쪽마다 캡처한다. 저장 방식이 '여러 쪽'일 때만 그린다 */}
        {pdfLayout === 'paged' && (
          <div id="pdf-pages-panel" style={{ width: '297mm' }}>
            <PreviewPanel
              meta={shownMeta}
              calculation={
                previewSnapshot
                  ? calculateQuote(previewSnapshot.items, previewSnapshot.meta.vatRate, quoteCalcOptions(previewSnapshot.meta))
                  : calculation
              }
              categoryLabels={categoryLabels}
              showPolicies={true}
              pageMode="paged"
              forExport
            />
          </div>
        )}
      </div>

      {/* Saved Quotes Panel */}
      {showSavedPanel && (
        <SavedQuotesPanel
          savedQuotes={savedQuotes}
          onSaveCurrent={handleSaveCurrentQuote}
          onLoad={handleLoadSavedQuote}
          onDelete={handleDeleteSavedQuote}
          onMergeExport={handleMergeExport}
          onClose={() => setShowSavedPanel(false)}
          isMerging={isMerging}
          pdfLayout={pdfLayout}
        />
      )}

      {/* Hidden merge render panel */}
      {mergeRenderData && (
        <div
          style={{
            position: 'fixed',
            left: '-9999px',
            top: 0,
            width: '297mm',
            height: 'auto',
            pointerEvents: 'none',
            overflow: 'visible',
          }}
        >
          <div id="pdf-merge-panel" style={{ width: '297mm' }}>
            <PreviewPanel
              meta={mergeRenderData.meta}
              calculation={calculateQuote(mergeRenderData.items, mergeRenderData.meta.vatRate, quoteCalcOptions(mergeRenderData.meta))}
              // 저장 당시의 구분 이름으로 그린다. 옛 저장본(필드 없음)은 현재 화면의 구분 이름으로 대신한다.
              categoryLabels={mergeRenderData.categoryLabels ?? categoryLabels}
              showPolicies={true}
              pageMode={pdfLayout}
              forExport
            />
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={confirmModal.onConfirm}
        onCancel={closeConfirmModal}
        isDestructive={confirmModal.isDestructive}
      />

      <NotesMismatchModal
        isOpen={pendingExport !== null}
        planType={planType}
        mismatches={notesMismatches}
        onFix={handleNotesModalFix}
        onSaveAnyway={handleNotesModalSaveAnyway}
        onClose={() => setPendingExport(null)}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <ProtectedRoute>
        <QuoteBuilder />
      </ProtectedRoute>
    </AuthProvider>
  );
}
