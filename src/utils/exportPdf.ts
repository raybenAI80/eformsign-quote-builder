import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import { toast } from 'sonner';
import download from 'downloadjs';
import { loadPdfFonts, registerPdfFonts, loadScreenFonts, resolvePdfFont } from './fontLoader';
import { extractTextElements, TextElement } from './textExtractor';
import { installFontMetricsFix } from './html2canvasMetrics';
import { prepareClonedDocument } from './captureStyles';
import { applyPdfMetadata, buildMergedPdfTitle, MERGED_PDF_KEYWORDS, type PdfInfo } from './pdfMetadata';
import type { PdfLayout } from './pdfLayoutPref';
import { QuoteMeta, QuoteItem } from '../types';
import { logUsage } from './usageLog';
import type { CategoryLabel } from '../constants';
import { sanitizeExportFilename } from './exportFilename';

// ─────────────────────────────────────────────────────────────────────────────
// 공용 PDF 레이아웃 / 텍스트 레이어 헬퍼
//
// 단일 견적(exportToPdf)과 병합 견적(capturePageIntoPdf)이 "반드시" 아래 함수들만
// 사용한다. 예전에 baseline 계산이 두 곳으로 복사되면서 어긋난 적이 있고,
// 병합 PDF가 이미지-only(검색 불가)로 나가던 결함이 그 대가였다.
// ─────────────────────────────────────────────────────────────────────────────

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const PAGE_MARGIN_X_MM = 2; // Reduced from 5mm to prevent grid collapse
const PAGE_MARGIN_Y_MM = 2; // Reduced from 5mm

/**
 * PDF 래스터 화질. 단일 견적(exportToPdf)과 병합 견적(capturePageIntoPdf)이 같은 값을 쓴다.
 * 캡처 배율 3 · JPEG 0.9 는 배율 2 · JPEG 0.95 보다 글자가 선명하다(품목 3개 견적 기준 PDF 0.87MB → 1.05MB).
 * 이 값에 의존하는 좌표 계산은 없다: 이미지 배치(pxToMm)는 canvas.width 로, 텍스트 레이어는
 * 요소 CSS 크기로 구한다. PNG 내보내기(exportToImage)는 별도로 배율 2 를 유지한다.
 */
const PDF_CAPTURE_SCALE = 3;
const PDF_JPEG_QUALITY = 0.9;

/** DEBUG MODE - Set to true to see text placement (red text visible) */
const DEBUG_OCR = false;

/**
 * 텍스트 레이어를 빨간 글씨로 보이게 할지 여부.
 *
 * 상수 DEBUG_OCR 외에 런타임 플래그(window.__PDF_DEBUG_OCR__)도 본다.
 * 텍스트 레이어 정렬을 "실제 래스터 픽셀"로 검증하는 오라클이 같은 빌드에서
 * 정상본/디버그본 두 PDF를 뽑아 비교할 수 있어야 하기 때문이다.
 * (프로덕션 경로는 플래그를 세팅하지 않으므로 항상 false)
 */
function isDebugOcr(): boolean {
    if (DEBUG_OCR) return true;
    return typeof window !== 'undefined' &&
        (window as unknown as { __PDF_DEBUG_OCR__?: boolean }).__PDF_DEBUG_OCR__ === true;
}

interface PageImageLayout {
    imgWidth: number;
    imgHeight: number;
    offsetX: number;
    offsetY: number;
}

/**
 * A4 세로 페이지 안에 원본 요소를 "비율 유지 + 상단 정렬"로 배치했을 때의
 * 이미지 크기(mm)와 오프셋(mm)을 구한다.
 */
function computePageImageLayout(elementWidth: number, elementHeight: number): PageImageLayout {
    const availableWidth = A4_WIDTH_MM - PAGE_MARGIN_X_MM * 2;
    const availableHeight = A4_HEIGHT_MM - PAGE_MARGIN_Y_MM * 2;

    const originalAspect = elementWidth / elementHeight;
    const targetAspect = availableWidth / availableHeight;

    if (originalAspect > targetAspect) {
        const imgWidth = availableWidth;
        return {
            imgWidth,
            imgHeight: imgWidth / originalAspect,
            offsetX: PAGE_MARGIN_X_MM,
            // Top alignment instead of center - removes extra top/bottom margins
            offsetY: PAGE_MARGIN_Y_MM,
        };
    }

    const imgHeight = availableHeight;
    const imgWidth = imgHeight * originalAspect;
    return {
        imgWidth,
        imgHeight,
        offsetX: PAGE_MARGIN_X_MM + (availableWidth - imgWidth) / 2,
        offsetY: PAGE_MARGIN_Y_MM,
    };
}

/**
 * 한 장에 맞춰 저장할 때 글자가 어느 비율로 줄어드는지(1 = 그대로). 용지 폭에 맞췄을 때의 이미지 폭 대비,
 * 높이에 맞추느라 줄어든 이미지 폭의 비율이다. 저장 방식 메뉴의 "글자 약 N%" 문구가 이 값을 쓴다.
 */
export function estimatePdfFitScale(elementWidth: number, elementHeight: number): number {
    if (!elementWidth || !elementHeight) return 1;
    const { imgWidth } = computePageImageLayout(elementWidth, elementHeight);
    return Math.min(1, imgWidth / (A4_WIDTH_MM - PAGE_MARGIN_X_MM * 2));
}

/** jsPDF GState(불투명도) 설정. 타입 정의에 없어서 안전하게 감싼다. */
function setPdfOpacity(pdf: jsPDF, opacity: number): void {
    try {
        // @ts-expect-error - jsPDF GState is not in type definitions
        const gState = new pdf.GState({ opacity });
        pdf.setGState(gState);
    } catch {
        // GState not supported in this version
    }
}

/**
 * 이미지 위에 투명 텍스트 레이어를 그린다 (검색/복사 가능하게).
 *
 * @param pageNumber 텍스트를 올릴 페이지 번호 (1-base). 명시적으로 지정해서
 *                   "현재 페이지"에 대한 암묵적 가정을 없앤다.
 * @returns 실제로 그려진 텍스트 조각 수
 */
function drawInvisibleTextLayer(
    pdf: jsPDF,
    textElements: TextElement[],
    offsetX: number,
    offsetY: number,
    a4Width: number,
    a4Height: number,
    pageNumber: number
): number {
    let drawn = 0;

    try {
        if (textElements.length === 0) {
            console.warn('No text elements extracted');
        }

        pdf.setPage(pageNumber);

        const debugOcr = isDebugOcr();
        if (debugOcr) {
            pdf.setTextColor(255, 0, 0); // Red for debugging
        } else {
            pdf.setTextColor(255, 255, 255);
            setPdfOpacity(pdf, 0.01);
        }

        try {
            for (const textEl of textElements) {
                const finalX = textEl.x + offsetX;
                // textEl.y는 글리프 박스(ascent+descent) 상단이고 jsPDF는 baseline 기준으로
                // 그린다. baselineMm은 html2canvas가 이미지를 그릴 때 쓰는 것과 동일한
                // 탐침으로 측정한 값이므로, 그대로 더하면 이미지 글리프와 겹친다.
                //
                // ★ 예전 코드는 line-height 기반 half-leading 보정 + "글리프 높이의 80%"
                //   추정치를 썼다. getClientRects()의 rect는 line box가 아니라 글리프 박스라
                //   half-leading 보정 자체가 성립하지 않았고, 무엇보다 html2canvas가 실제로
                //   글자를 찍는 위치와는 무관한 모델이었다.
                const finalY = textEl.y + offsetY + textEl.baselineMm;

                if (finalY > a4Height || finalY < 0) continue;
                if (finalX < 0 || finalX > a4Width) continue;

                pdf.setFontSize(textEl.fontSize);
                // 화면 요소와 같은 글꼴을 고른다 (Paperlogy·Pretendard)
                const pdfFont = resolvePdfFont(textEl.fontFamily, textEl.fontWeight);
                pdf.setFont(pdfFont.family, pdfFont.style);

                pdf.text(textEl.text, finalX, finalY);
                drawn++;
            }
        } finally {
            // Reset GState — 페이지마다 반드시 되돌려서 다음 페이지로 opacity가 새지 않게 한다
            if (!debugOcr) {
                setPdfOpacity(pdf, 1);
            }
        }

        console.log(`OCR text layer added successfully (page ${pageNumber}: ${drawn}/${textElements.length})`);
    } catch (textError) {
        console.warn('Failed to add OCR text layer:', textError);
    }

    return drawn;
}

interface PdfLinkBox {
    url: string;
    x: number;
    y: number;
    w: number;
    h: number;
}

/**
 * `a.pdf-target-link`(사업자등록증/통장사본 등)의 위치를 PDF 좌표(mm)로 변환한다.
 *
 * ★ DOM 측정 함수이므로 반드시 "scale 리셋 구간" 안에서, 그리고 캡처와 같은
 *   레이아웃 상태에서 호출해야 한다. containerRect와 링크 rect가 동일한 스케일로
 *   측정되므로 (rect - containerRect) / containerRect.width 비율은 스케일 불변이다.
 */
function extractLinkBoxes(
    element: HTMLElement,
    imgWidth: number,
    offsetX: number,
    offsetY: number
): PdfLinkBox[] {
    const boxes: PdfLinkBox[] = [];
    const links = element.querySelectorAll('a.pdf-target-link');
    const containerRect = element.getBoundingClientRect();
    const actualPxToMm = imgWidth / containerRect.width;

    links.forEach((link) => {
        const href = link.getAttribute('href');
        if (!href) return;

        const rect = link.getBoundingClientRect();
        // Calculate position and add offset
        boxes.push({
            url: href,
            x: (rect.left - containerRect.left) * actualPxToMm + offsetX,
            y: (rect.top - containerRect.top) * actualPxToMm + offsetY,
            w: rect.width * actualPxToMm,
            h: rect.height * actualPxToMm,
        });
    });

    return boxes;
}

/** 추출된 링크 박스를 지정 페이지에 클릭 가능한 annotation으로 올린다. */
function drawLinkAnnotations(
    pdf: jsPDF,
    linkBoxes: PdfLinkBox[],
    a4Height: number,
    pageNumber: number
): number {
    let drawn = 0;

    for (const box of linkBoxes) {
        if (box.y < a4Height && box.y > 0) {
            pdf.setPage(pageNumber);
            pdf.link(box.x, box.y, box.w, box.h, { url: box.url });
            drawn++;
        }
    }

    return drawn;
}

/**
 * 미리보기를 줄여 보여 주는 조상 요소의 CSS scale 을 캡처 동안 1 로 되돌리고, 복원 함수를 돌려준다.
 * 줄어든 상태로 캡처하면 html2canvas 가 줄 위치는 축소 좌표로, 글자 크기는 원래 크기로 그려
 * 글자가 겹치고 아래로 밀린다. PDF 경로(exportToPdf)가 같은 방식으로 되돌린다.
 */
function resetAncestorScale(element: HTMLElement): () => void {
    let wrapper: HTMLElement | null = element.parentElement;
    while (wrapper) {
        if (wrapper.style.transform && wrapper.style.transform.includes('scale')) {
            const original = wrapper.style.transform;
            wrapper.style.transform = 'scale(1)';
            void wrapper.offsetHeight; // 레이아웃 강제 갱신
            return () => {
                wrapper!.style.transform = original;
            };
        }
        wrapper = wrapper.parentElement;
    }
    return () => {};
}

export const exportToImage = async (elementId: string, fileName: string) => {
    const element = document.getElementById(elementId);
    if (!element) {
        console.error(`Element with id ${elementId} not found`);
        return;
    }

    try {
        toast.loading('이미지 생성 중...', { id: 'png-export' });
        // 화면 글꼴이 로드 전이면 대체 글꼴로 찍히므로 먼저 기다린다
        await loadScreenFonts();

        // PDF 경로와 같이 baseline 탐침 보정을 캡처 구간 동안만 건다 (html2canvasMetrics.ts 주석 참고).
        // 보정이 없으면 html2canvas 가 모든 글자를 약 0.46em 아래에 그린다.
        const restoreScale = resetAncestorScale(element);
        const uninstallMetricsFix = installFontMetricsFix();
        let canvas: HTMLCanvasElement;
        try {
            canvas = await html2canvas(element, {
                scale: 2,
                useCORS: true,
                backgroundColor: '#ffffff',
                onclone: cloned => prepareClonedDocument(cloned),
            });
        } finally {
            uninstallMetricsFix();
            restoreScale();
        }

        // PDF 저장과 같은 규칙(sanitizeExportFilename): 괄호는 지우고, 금지 글자는 밑줄 하나로
        const safeFileName = sanitizeExportFilename(fileName, 'png');
        canvas.toBlob((blob) => {
            if (blob) {
                download(blob, safeFileName, 'image/png');
                toast.success(`PNG 이미지로 저장했습니다: ${safeFileName}`, { id: 'png-export' });
                void logUsage('png_export');
            } else {
                toast.error('이미지 저장 중 오류가 발생했습니다.', { id: 'png-export' });
            }
        }, 'image/png');
    } catch (error) {
        console.error('Error exporting to image:', error);
        toast.error('이미지 저장 중 오류가 발생했습니다.', { id: 'png-export' });
    }
};

/**
 * @param info PDF 문서 정보(제목·키워드). 생략하면 파일 이름을 제목으로 쓴다.
 */
export type { PdfLayout };

/** 캡처 대상 요소 목록. 여러 쪽 모드는 쪽 용지(.qd-page)마다, 한 장 모드는 요소 하나. */
function collectPageElements(root: HTMLElement, layout: PdfLayout): HTMLElement[] {
    if (layout !== 'paged') return [root];
    return Array.from(root.querySelectorAll<HTMLElement>('.qd-page'));
}

/**
 * @param elementId 한 장 모드는 용지 하나를 담은 패널, 여러 쪽 모드는 쪽 용지들을 담은 패널의 id
 * @param info PDF 문서 정보(제목·키워드). 생략하면 파일 이름을 제목으로 쓴다.
 * @param layout 'fit' = A4 한 장에 맞춤(기본), 'paged' = 쪽마다 용지 하나씩 여러 쪽
 */
export const exportToPdf = async (elementId: string, fileName: string, info?: PdfInfo, layout: PdfLayout = 'fit') => {
    const element = document.getElementById(elementId);
    if (!element) {
        console.error(`Element with id ${elementId} not found`);
        return;
    }

    try {
        // IMPORTANT: Request save location FIRST, before any heavy processing
        // This must happen within 5 seconds of user click (User Activation window)
        const safeFileName = sanitizeExportFilename(fileName, 'pdf');
        let fileHandle: FileSystemFileHandle | null = null;

        if (window.showSaveFilePicker) {
            try {
                fileHandle = await window.showSaveFilePicker({
                    suggestedName: safeFileName,
                    types: [{
                        description: 'PDF Document',
                        accept: { 'application/pdf': ['.pdf'] },
                    }],
                });
            } catch (err: unknown) {
                if (err instanceof Error && err.name === 'AbortError') {
                    // User cancelled the save dialog
                    return;
                }
                console.warn('File System Access API failed, will use fallback:', err);
            }
        }

        toast.loading('PDF 생성 중... (폰트 로딩)', { id: 'pdf-export' });

        // 0. Load Korean fonts first (Paperlogy·Pretendard)
        await loadPdfFonts();
        // 화면 글꼴(woff2)도 캡처 전에 로드를 끝낸다 — 아니면 첫 내보내기가 대체 글꼴로 찍힌다
        await loadScreenFonts();

        const pageElements = collectPageElements(element, layout);
        if (pageElements.length === 0) {
            throw new Error('저장할 쪽을 찾을 수 없습니다. (여러 쪽 렌더링이 아직 끝나지 않았습니다)');
        }

        const pdf = new jsPDF({
            orientation: 'p',  // Portrait 세로
            unit: 'mm',
            format: 'a4',      // Standard A4 (210x297mm in portrait)
            compress: true
        });

        // Register Korean font
        registerPdfFonts(pdf);
        applyPdfMetadata(pdf, info ?? { title: fileName, keywords: '' });

        // 쪽마다 이미지 + 투명 텍스트 레이어 + 링크를 올린다 (한 장 모드는 쪽이 하나)
        for (let i = 0; i < pageElements.length; i++) {
            toast.loading(
                pageElements.length > 1
                    ? `PDF 생성 중... (${i + 1}/${pageElements.length}쪽 캡처)`
                    : 'PDF 생성 중... (이미지 캡처)',
                { id: 'pdf-export' }
            );
            await capturePageIntoPdf(pdf, pageElements[i], i === 0);
        }

        console.log(`Generated ${pageElements.length}-page A4 Portrait PDF (${layout})`);

        // Save PDF using the fileHandle obtained earlier (or fallback to download)
        toast.loading('PDF 생성 중... (저장)', { id: 'pdf-export' });
        const blob = pdf.output('blob');

        if (fileHandle) {
            // Use the file handle obtained at the start (within User Activation window)
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            toast.success(`PDF를 저장했습니다: ${fileHandle.name || safeFileName}`, { id: 'pdf-export' });
        } else {
            // Fallback: direct download
            download(blob, safeFileName, 'application/pdf');
            toast.success(`PDF를 다운로드 폴더에 저장했습니다: ${safeFileName}`, { id: 'pdf-export' });
        }
        void logUsage('pdf_export', { kind: 'single' });

    } catch (error) {
        console.error('Error exporting to PDF:', error);
        toast.error('PDF 저장 중 오류가 발생했습니다.', { id: 'pdf-export' });
    }
};

/**
 * 요소 하나(한 장 용지 또는 여러 쪽 모드의 쪽 용지 하나)를 PDF 한 쪽으로 올린다. 한 장 저장·여러 쪽 저장·병합 저장이 모두 이 함수를 쓴다.
 *
 * 단일 견적(exportToPdf)과 동일하게 이미지 + 투명 텍스트 레이어 + 링크 annotation을
 * 모두 올린다. 그래야 병합 PDF도 검색/복사가 된다.
 */
async function capturePageIntoPdf(
    pdf: jsPDF,
    element: HTMLElement,
    isFirstPage: boolean
): Promise<void> {
    // 화면 글꼴이 이 페이지 렌더에 맞게 로드돼 있는지 확인 (이미 로드됐으면 즉시 끝난다)
    await loadScreenFonts();

    // Reset scale transform for accurate capture
    let scaleWrapper: HTMLElement | null = element.parentElement;
    let originalTransform = '';
    while (scaleWrapper) {
        if (scaleWrapper.style.transform && scaleWrapper.style.transform.includes('scale')) {
            originalTransform = scaleWrapper.style.transform;
            scaleWrapper.style.transform = 'scale(1)';
            void scaleWrapper.offsetHeight;
            break;
        }
        scaleWrapper = scaleWrapper.parentElement;
    }

    // offsetWidth/Height는 CSS transform의 영향을 받지 않는다 (getBoundingClientRect와 다름)
    const elementWidth = element.offsetWidth;
    const elementHeight = element.offsetHeight;

    if (elementWidth === 0 || elementHeight === 0) {
        if (scaleWrapper && originalTransform) {
            scaleWrapper.style.transform = originalTransform;
        }
        throw new Error('렌더링 패널이 화면에 표시되지 않습니다. (width 또는 height가 0)');
    }

    const a4Width = A4_WIDTH_MM;
    const a4Height = A4_HEIGHT_MM;
    const { imgWidth, imgHeight, offsetX, offsetY } = computePageImageLayout(elementWidth, elementHeight);

    // ★ 텍스트/링크 추출은 반드시 "scale 리셋 구간" 안에서 한다.
    //   getBoundingClientRect는 CSS transform의 영향을 받으므로 복원 후에 재면 어긋난다.
    //   pxToMm도 단일 견적 경로와 동일하게 imgWidth / element.offsetWidth 로 구한다.
    //   (하드코딩 96dpi 환산을 쓰면 프리뷰 297mm → 이미지 ~206mm 축소분만큼 글자가 커진다)
    const pxToMmForText = imgWidth / elementWidth;

    // ★ 단일 견적 경로와 동일하게, 추출과 캡처를 같은 CSS 상태(폰트 지표 보정 적용)에서 한다.
    const uninstallMetricsFix = installFontMetricsFix();
    let textElements: TextElement[];
    let linkBoxes: PdfLinkBox[];
    let canvas: HTMLCanvasElement;
    try {
        textElements = extractTextElements(
            element,
            element.getBoundingClientRect(),
            pxToMmForText,
            0
        );
        linkBoxes = extractLinkBoxes(element, imgWidth, offsetX, offsetY);

        canvas = await html2canvas(element, {
            scale: PDF_CAPTURE_SCALE,
            useCORS: true,
            backgroundColor: '#ffffff',
            // 복제본이 CSS 파일을 다시 받다 실패하면 서식 없이 찍힌다 — 화면에 로드된 규칙을 직접 넣는다 (captureStyles.ts)
            onclone: cloned => prepareClonedDocument(cloned),
            logging: false,
            windowWidth: element.scrollWidth,
            windowHeight: element.scrollHeight,
            x: 0,
            y: 0,
            scrollX: 0,
            scrollY: 0,
        });
    } finally {
        uninstallMetricsFix();
    }

    if (scaleWrapper && originalTransform) {
        scaleWrapper.style.transform = originalTransform;
    }

    if (!canvas.width || !canvas.height) {
        throw new Error('html2canvas가 빈 캔버스를 반환했습니다.');
    }

    if (!isFirstPage) {
        pdf.addPage();
    }

    // addPage() 직후의 "현재 페이지"에 의존하지 않고 대상 페이지를 명시한다.
    const pageNumber = pdf.getNumberOfPages();
    pdf.setPage(pageNumber);

    const imgData = canvas.toDataURL('image/jpeg', PDF_JPEG_QUALITY);
    pdf.addImage(imgData, 'JPEG', offsetX, offsetY, imgWidth, imgHeight);

    const linksDrawn = drawLinkAnnotations(pdf, linkBoxes, a4Height, pageNumber);
    const textDrawn = drawInvisibleTextLayer(pdf, textElements, offsetX, offsetY, a4Width, a4Height, pageNumber);

    console.log(
        `PDF page ${pageNumber}: element ${elementWidth}x${elementHeight}px → ${imgWidth.toFixed(2)}x${imgHeight.toFixed(2)}mm, ` +
        `pxToMm=${pxToMmForText}, text ${textDrawn}/${textElements.length}, links ${linksDrawn}/${linkBoxes.length}`
    );
}

/**
 * Render multiple quotes into a single multi-page PDF.
 *
 * @param quotes        Array of quote data to merge (한 장 모드는 견적 1건 = 1쪽, 여러 쪽 모드는 견적 1건 = 쪽 N개)
 * @param fileName      Output filename (without .pdf)
 * @param setRenderData Setter that swaps the hidden merge panel's data; pass null to clean up
 * @param elementId     DOM id of the hidden render panel (default: 'pdf-merge-panel')
 * @param layout        'fit' = 견적마다 한 장에 맞춤, 'paged' = 견적마다 여러 쪽(쪽 번호는 견적별)
 */
export const exportMergedPdf = async (
    quotes: Array<{ name: string; meta: QuoteMeta; items: QuoteItem[]; categoryLabels?: CategoryLabel[] }>,
    fileName: string,
    setRenderData: (data: { meta: QuoteMeta; items: QuoteItem[]; categoryLabels?: CategoryLabel[] } | null) => void,
    elementId: string = 'pdf-merge-panel',
    layout: PdfLayout = 'fit'
): Promise<boolean> => {
    if (quotes.length === 0) {
        toast.error('병합할 견적서를 선택해주세요.');
        return false;
    }

    const safeFileName = sanitizeExportFilename(fileName, 'pdf');
    let fileHandle: FileSystemFileHandle | null = null;

    // Request save location first (User Activation window)
    if (window.showSaveFilePicker) {
        try {
            fileHandle = await window.showSaveFilePicker({
                suggestedName: safeFileName,
                types: [{ description: 'PDF Document', accept: { 'application/pdf': ['.pdf'] } }],
            });
        } catch (err: unknown) {
            if (err instanceof Error && err.name === 'AbortError') return false;
            console.warn('File System Access API failed, will use fallback:', err);
        }
    }

    toast.loading(`병합 PDF 생성 중... (0/${quotes.length})`, { id: 'pdf-merge' });

    try {
        await loadPdfFonts();
        await loadScreenFonts();

        const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
        registerPdfFonts(pdf);
        applyPdfMetadata(pdf, { title: buildMergedPdfTitle(quotes.length), keywords: MERGED_PDF_KEYWORDS });

        let addedPages = 0;
        for (let i = 0; i < quotes.length; i++) {
            toast.loading(`병합 PDF 생성 중... (${i + 1}/${quotes.length})`, { id: 'pdf-merge' });

            // Swap data in the hidden panel
            setRenderData({ meta: quotes[i].meta, items: quotes[i].items, categoryLabels: quotes[i].categoryLabels });

            // Wait for React to re-render (two animation frames = reliable render)
            await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            // Extra settle time for complex layouts
            await new Promise<void>(resolve => setTimeout(resolve, 150));

            const element = document.getElementById(elementId);
            if (!element) throw new Error(`병합 렌더링 패널(#${elementId})을 찾을 수 없습니다.`);

            const pageElements = collectPageElements(element, layout);
            if (pageElements.length === 0) throw new Error(`견적 ${i + 1}의 쪽을 찾을 수 없습니다.`);
            for (const pageElement of pageElements) {
                await capturePageIntoPdf(pdf, pageElement, addedPages === 0);
                addedPages++;
            }
        }

        const blob = pdf.output('blob');
        if (fileHandle) {
            const writable = await fileHandle.createWritable();
            await writable.write(blob);
            await writable.close();
            toast.success(`견적서 ${quotes.length}건 병합 PDF를 저장했습니다: ${fileHandle.name || safeFileName}`, { id: 'pdf-merge' });
        } else {
            download(blob, safeFileName, 'application/pdf');
            toast.success(`견적서 ${quotes.length}건 병합 PDF를 내려받았습니다: ${safeFileName}`, { id: 'pdf-merge' });
        }
        void logUsage('pdf_export', { kind: 'merged', quote_count: quotes.length });
        return true;
    } catch (error) {
        console.error('Error exporting merged PDF:', error);
        toast.error('병합 PDF 저장 중 오류가 발생했습니다.', { id: 'pdf-merge' });
        return false;
    } finally {
        setRenderData(null);
    }
};
