// 구축형(On-premise) 견적서 브라우저 시나리오 검증.
// 옵션 탭 「구축형 견적서」 선택(유지보수 요율 12%) → 프로젝트명·대금지불조건 선택 → 항목 탭 「이중화+재해복구」→「이중화」 구성 버튼(확인 창)
// → 빠른 추가(연동 인건비=협의 필요 2행, 3rd Party 1행, 테넌트 1행)
// → 할인율·수량 입력, 인건비 행 등급·M/M(소수)·단가, 비고(강조 줄 포함), 구분 아래 참고 문구(강조 줄 추가) → 구축형 참고사항 불러오기
// → 가견적 문구 넣기 → 미리보기(제목·머리 A안·머리 견적금액·구분 소계·총계·협의 필요·인건비 열 이름 행·비고 칸·구분 참고 문구 4개·강조 빨강·결제 정보 없음·F1 하단·금액 한 줄
//   ·테넌트(연간)를 합계·총계·견적금액에서 빼고 「연간 테넌트 사용료」 줄) → 정가 합계 표시 켜기(정가 합계·할인 금액 줄)
// → PDF·PNG 저장 → PDF 글자 대조. 기대와 다르면 exit 1.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node --env-file=<.env> --env-file=<.env.local> tools/verify-onprem.mjs <출력 폴더>
//   (QB_BASE_URL 이 있으면 vite 를 새로 띄우지 않는다. verify:export 가 쓴다)
// 결과: <출력 폴더>/onprem-*.png(옵션·항목·미리보기), onprem.pdf, onprem-pdf-<쪽>.png, onprem.png, results.json
// 견적 값은 모두 가상 값이다(실제 고객 견적의 이름·금액을 쓰지 않는다).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, fillBasic, fillSales, downloadTo, launchBrowser, runPython, dismissOnboarding, acceptConfirmModal } from './lib/quote-driver.mjs';

const OUT = resolve(process.argv[2] ?? '.work/verify-onprem');
mkdirSync(OUT, { recursive: true });
const { chromium } = loadPlaywright();
const results = { steps: {}, failures: [] };
const fail = (key, msg) => results.failures.push(`${key}: ${msg}`);
const expect = (key, cond, msg) => { if (!cond) fail(key, msg); };
const norm = s => String(s ?? '').replace(/\s+/g, ' ').trim();

// 기대값 (구현을 import 하지 않고 따로 적는다)
const PROJECT = '가상 전자계약 플랫폼 구축';
// 운영계 2억 × 2 × (1-50%) = 2억, 개발계 2억 × 1 × (1-85%) = 3천만 → 라이선스 소계 2.3억
// 3rd Party 1행 = 1천만. 인건비: 연동 1행 = 협의 필요(합계 제외), 2행 = 특급 2.5 M/M × 12,000,000 = 3천만
// 테넌트(연간) 10 × 150,000 = 150만 → 합계·총계·견적금액에 넣지 않고 「연간 테넌트 사용료」 줄로만
const LICENSE_SUB = '230,000,000';
const THIRD_SUB = '10,000,000';
const LABOR_SUB = '30,000,000';
const TENANT_SUB = '1,500,000';
const SUPPLY = '270,000,000';
const GRAND = '297,000,000';
const HEAD_AMOUNT = `견적금액: 금 이억구천칠백만 원정 (${GRAND}) / VAT 포함`;
const ANNUAL_LINE = `연간 테넌트 사용료 (VAT 별도) ${TENANT_SUB}원 / 매년`;
// 정가 합계 = 운영계 4억 + 개발계 2억 + 3rd Party 1천만 + 인건비 3천만(협의 필요·테넌트 제외) = 6.4억, 할인 = 6.4억 - 2.7억 = 3.7억(58%)
const LIST_TOTAL = '정가 합계 640,000,000원';
const LIST_DISCOUNT = '할인 금액 (58%) -370,000,000원';
const PAYMENT_ALT = '현금 또는 원청 결제조건';
const REMARK_EM = '이중화 서버 기준'; // 「! 이중화 서버 기준」으로 넣어 강조
const SECTION_EM = '가상 강조 참고 줄';
const EM_COLOR = 'rgb(198, 40, 40)';
// 유지보수 기본 문구(요율 칩 12%). 2026-12-15 실제 견적 문구로 바꾸며 연간 금액(약 27,600,000원)은 기본 문구에서 뺐다.
const MAINT_LINE = '라이선스 품목 공급가의 연 12% 적용 (업그레이드 및 정기 점검, 기능 추가 희망 시 별도 협의)';
const OLD_ANNUAL = '약 27,600,000원';
const TENANT_NOTE = '테넌트 사용료는 초기 도입 비용 및 서버 라이선스 유지보수 비용과 별도입니다.';

function pdfText(file) {
  const py = 'import sys,json,fitz;d=fitz.open(sys.argv[1]);print(json.dumps([p.get_text() for p in d]))';
  const r = runPython(['-c', py, file]);
  if (r.status !== 0) throw new Error(`PDF 글자 추출 실패: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

function pdfPagesPng(file, prefix) {
  const py = 'import sys,fitz;d=fitz.open(sys.argv[1])\nfor i,p in enumerate(d): p.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(f"{sys.argv[2]}-{i+1}.png")\nprint(len(d))';
  const r = runPython(['-c', py, file, prefix]);
  if (r.status !== 0) throw new Error(`PDF 렌더 실패: ${r.stderr}`);
  return Number(r.stdout.trim());
}

/** 미리보기 용지 하나에서 구축형 표시를 읽는다. 금액 칸은 그려진 줄 수(서로 다른 top 개수)도 센다. */
const readPaper = (page, root) => page.evaluate(root => {
  const paper = document.querySelector(root);
  if (!paper) return null;
  const lines = el => {
    const r = document.createRange();
    r.selectNodeContents(el);
    return new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))).size;
  };
  const amountCells = [...paper.querySelectorAll('table.qd-op td.qd-amt')];
  return {
    title: paper.querySelector('.qd-title, .qd-thin-t')?.textContent?.trim() ?? null,
    // A안 머리(구축형 기본)는 견적금액을 머리 아래 줄에 둔다. 아니면 총계 아래 한 줄
    headAmount: (() => {
      const a = paper.querySelector('[data-testid="quote-head-amount"] .qd-hd-amt');
      if (a) return `견적금액: ${a.textContent.replace(/\s+/g, ' ').trim()}`;
      return paper.querySelector('[data-testid="onprem-head-amount"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    })(),
    headAmountLines: (() => {
      const el = paper.querySelector('[data-testid="quote-head-amount"] .qd-hd-amt') ?? paper.querySelector('[data-testid="onprem-head-amount"]');
      return el ? lines(el) : null;
    })(),
    amountTwice: Boolean(paper.querySelector('[data-testid="quote-head-amount"]') && paper.querySelector('[data-testid="onprem-head-amount"]')),
    headLayout: paper.querySelector('[data-testid="quote-head-compact"]') ? 'compact' : 'classic',
    // 프로젝트명은 머리 표 첫 줄, 고객사명과 같은 크기·굵기(강조색은 견적금액만)
    projectStyle: (() => {
      const pj = paper.querySelector('[data-testid="onprem-project"] .qd-hd-nm');
      const nm = paper.querySelector('.qd-hd-grid .qd-hd-nm');
      if (!pj || !nm) return null;
      const f = el => { const c = getComputedStyle(el); return [c.fontSize, c.fontWeight, c.color].join(' '); };
      const first = paper.querySelector('.qd-hd-tbl > div');
      return { same: f(pj) === f(nm), first: Boolean(first && first.contains(pj)), pj: f(pj) };
    })(),
    head: [paper.querySelector('[data-testid="onprem-project"]')?.innerText, paper.querySelector('[data-testid="onprem-payment"]')?.innerText].join(' | '),
    oldHeadBox: Boolean(paper.querySelector('[data-testid="onprem-head"]')),
    tableTop: Math.round(paper.querySelector('table.qd-items').getBoundingClientRect().top - paper.getBoundingClientRect().top),
    headers: [...paper.querySelectorAll('table.qd-op thead th')].map(th => th.textContent.trim()),
    cats: [...paper.querySelectorAll('table.qd-op tr.qd-cat td')].map(td => td.textContent.trim()),
    subs: [...paper.querySelectorAll('table.qd-op tr.qd-op-sub')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()),
    negotiableAmount: [...paper.querySelectorAll('table.qd-op tr[data-negotiable="true"] td.qd-amt')].pop()?.textContent?.trim() ?? null,
    laborHead: paper.querySelector('[data-testid="onprem-labor-head"]')?.innerText?.replace(/\s+/g, ' ').trim() ?? null,
    grades: [...paper.querySelectorAll('table.qd-op tbody tr:not(.qd-cat) td.qd-op-c')].map(td => td.textContent.trim()),
    qtys: [...paper.querySelectorAll('table.qd-op tbody tr td:nth-child(4)')].map(td => td.textContent.trim()),
    remarks: [...paper.querySelectorAll('table.qd-op td.qd-op-rmk')].map(td => td.innerText.trim()).filter(Boolean),
    sectionNotes: [...paper.querySelectorAll('[data-testid="onprem-section-note"]')].map(tr => tr.innerText.trim()),
    emphasis: [...paper.querySelectorAll('.qd-em')].map(el => ({ text: el.textContent.trim(), color: getComputedStyle(el).color })),
    divisions: [...paper.querySelectorAll('table.qd-op td.qd-op-div')].map(td => td.textContent.trim()),
    multiLineAmounts: amountCells.filter(td => td.textContent.trim() && lines(td) > 1).map(td => td.textContent.trim()),
    sum: paper.querySelector('[data-testid="onprem-sum"]')?.innerText?.replace(/\s+/g, ' ').trim() ?? null,
    grand: paper.querySelector('[data-testid="onprem-grand-total"]')?.textContent?.trim() ?? null,
    annual: paper.querySelector('[data-testid="onprem-annual"]')?.innerText?.replace(/\s+/g, ' ').trim() ?? null,
    listTotal: paper.querySelector('[data-testid="onprem-list-total"]')?.innerText?.replace(/\s+/g, ' ').trim() ?? null,
    listDiscount: paper.querySelector('[data-testid="onprem-list-discount"]')?.innerText?.replace(/\s+/g, ' ').trim() ?? null,
    hasPayment: Boolean(paper.querySelector('.qd-pay')),
    footer: paper.querySelector('.qd-foot')?.getAttribute('data-footer') ?? null,
    notes: [...paper.querySelectorAll('.qd-notes p span')].map(s => s.textContent.trim()),
  };
}, root);

const vite = await startVite(Number(process.env.QB_PORT ?? 3023));
try {
  const browser = await launchBrowser(chromium);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 이미 없음 */ } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(String(e)));
    page.on('dialog', d => d.accept());
    await page.goto(`${vite.base}/?bypass-auth`);
    await dismissOnboarding(page);
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    await fillBasic(page, '(주)가상정보');
    await fillSales(page);

    // 1. 옵션 탭: 견적서 종류 카드 4종, 구축형 선택
    await page.getByRole('button', { name: /옵션/ }).first().click();
    await page.waitForTimeout(400);
    const cards = await page.locator('[data-branding]').evaluateAll(els => els.map(e => e.getAttribute('data-branding')));
    results.steps.cards = cards;
    expect('cards', JSON.stringify(cards) === JSON.stringify(['default', 'public', 'ai', 'onprem']), `카드 순서 ${cards}`);
    await page.locator('[data-branding="onprem"]').click();
    await acceptConfirmModal(page, '그대로 두고 바꾸기');
    await page.waitForTimeout(400);
    expect('maintenance', await page.getByTestId('onprem-maintenance').count() === 1, '유지보수 설정이 보이지 않음');
    const rateChips = await page.getByTestId('onprem-maintenance').locator('[role="group"] button').allTextContents();
    results.steps.rateChips = rateChips;
    expect('maintenance', JSON.stringify(rateChips) === JSON.stringify(['10%', '12%', '15%', '20% (업데이트 포함)', '직접 입력']), `요율 칩 ${rateChips}`);
    await page.getByTestId('onprem-maintenance').getByRole('button', { name: '12%', exact: true }).click();
    expect('listToggle', !(await page.getByLabel('정가 합계 표시').isChecked()), '정가 합계 표시가 기본으로 켜져 있음');
    await page.locator('[data-branding="onprem"]').locator('xpath=ancestor::section[1]').screenshot({ path: join(OUT, 'onprem-options.png') });

    // 2. 기본 정보: 프로젝트명, 구축형 참고사항 불러오기
    await page.getByRole('button', { name: /기본 정보/ }).first().click();
    await page.waitForTimeout(400);
    await page.locator('#onprem-project-name').fill(PROJECT);
    const payment = await page.locator('#onprem-payment-terms').inputValue();
    results.steps.paymentDefault = payment;
    expect('payment', payment === '직불, 원청 기준에 따름', `대금지불조건 기본값 ${payment}`);
    const payOpts = page.getByTestId('onprem-payment-options');
    expect('payment', (await payOpts.locator('button').count()) === 3, `대금지불조건 선택지 ${await payOpts.locator('button').count()}개`);
    await payOpts.getByRole('button', { name: PAYMENT_ALT }).click();
    const paymentAlt = await page.locator('#onprem-payment-terms').inputValue();
    expect('payment', paymentAlt === PAYMENT_ALT, `선택지를 눌러도 값이 바뀌지 않음: ${paymentAlt}`);
    await payOpts.getByRole('button', { name: '직불, 원청 기준에 따름' }).click();
    expect('payment', (await page.locator('#onprem-payment-terms').inputValue()) === '직불, 원청 기준에 따름', '기본 선택지로 돌아가지 않음');

    // 3. 항목 탭: 구축형 빠른 추가만 보이고 고객 구분 탭은 숨김
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.waitForTimeout(400);
    expect('items', await page.getByTestId('onprem-quick-add').count() === 1, '구축형 빠른 추가가 없음');
    expect('items', await page.getByRole('button', { name: '지원사업용' }).count() === 0, '구축형인데 고객 구분 탭이 보임');
    expect('items', await page.getByRole('button', { name: /Enterprise 2,000건/ }).count() === 0, '구축형인데 SaaS 빠른 추가가 보임');
    // 구성 한 번에 넣기: 빈 상태에서 「이중화+재해복구」 → 라이선스 3행(운영계 2·개발계 1·재해복구 1), 「이중화」 → 확인 창 → 2행
    // 화면 미리보기 용지 하나만 읽는다(같은 id 의 용지가 둘 이상 있을 수 있다 — readPaper 와 같은 규칙)
    const divs = () => page.evaluate(() => [...(document.querySelector('#preview-panel')?.querySelectorAll('table.qd-op td.qd-op-div') ?? [])].map(td => td.textContent.trim()));
    const opQtys = () => page.evaluate(() => [...(document.querySelector('#preview-panel')?.querySelectorAll('table.qd-op tbody tr td:nth-child(4)') ?? [])].map(td => td.textContent.trim()));
    await page.locator('[data-onprem-layout="redundantDr"]').click();
    await page.waitForTimeout(400);
    results.steps.layoutDr = { divisions: await divs(), qtys: await opQtys() };
    expect('layout', JSON.stringify(results.steps.layoutDr.divisions) === JSON.stringify(['운영계', '개발계', '재해복구']), `이중화+재해복구 구분 ${results.steps.layoutDr.divisions}`);
    expect('layout', JSON.stringify(results.steps.layoutDr.qtys) === JSON.stringify(['2', '1', '1']), `이중화+재해복구 수량 ${results.steps.layoutDr.qtys}`);
    await page.locator('[data-onprem-layout="redundant"]').click();
    const dialog = page.getByRole('dialog');
    expect('layout', await dialog.waitFor({ timeout: 3000 }).then(() => true, () => false), '라이선스 행이 있는데 바꾸기 전 확인 창이 없음');
    await dialog.getByRole('button', { name: '확인' }).click();
    await page.waitForTimeout(400);
    results.steps.layoutRedundant = { divisions: await divs(), qtys: await opQtys() };
    expect('layout', JSON.stringify(results.steps.layoutRedundant.divisions) === JSON.stringify(['운영계', '개발계']), `이중화 구분 ${results.steps.layoutRedundant.divisions}`);
    expect('layout', JSON.stringify(results.steps.layoutRedundant.qtys) === JSON.stringify(['2', '1']), `이중화 수량 ${results.steps.layoutRedundant.qtys}`);
    for (const key of ['onpremIntegration', 'onpremIntegration', 'onpremThirdParty', 'onpremTenant']) {
      await page.locator(`[data-quick-add="${key}"]`).click();
      await page.waitForTimeout(300);
    }
    const qty = page.locator('xpath=//span[normalize-space()="수량"]/following::input[1]');
    const pct = page.locator('input[pattern="[0-9]*"]');
    await pct.nth(0).fill('50');
    await pct.nth(1).fill('85');
    await page.waitForTimeout(300);
    const negotiableChecked = await page.locator('[data-testid="onprem-row-fields"] input[type="checkbox"]').nth(2).isChecked();
    expect('items', negotiableChecked, '연동 인건비 행이 협의 필요로 추가되지 않음');
    // 두 번째 인건비 행: 협의 필요 해제 → 등급·M/M(소수)·단가
    await page.locator('[data-testid="onprem-row-fields"] input[type="checkbox"]').nth(3).uncheck();
    expect('items', await page.getByTestId('onprem-grade').count() === 2, '인건비 행에 등급 입력칸이 없음');
    await page.getByTestId('onprem-grade').nth(1).fill('특급');
    await page.getByTestId('onprem-mm').nth(1).fill('2.5');
    await page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]').nth(3).fill('12000000');
    // 3rd Party 1천만, 테넌트(마지막 행) 10 × 150,000
    await page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]').nth(4).fill('10000000');
    await page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]').last().fill('150000');
    await qty.last().fill('10');
    await page.getByTestId('onprem-remark').nth(0).fill(`! ${REMARK_EM}\n- 운영계 구성`);
    const licNote = page.locator('textarea[data-section-note="License"]');
    expect('items', (await licNote.inputValue()).includes('서버(4Core)와 도메인'), '라이선스 구분 참고 문구 기본값이 없음');
    await licNote.fill((await licNote.inputValue()) + `\n! ${SECTION_EM}`);
    await page.waitForTimeout(400);
    await page.locator('[data-testid="onprem-quick-add"]').screenshot({ path: join(OUT, 'onprem-quick-add.png') });

    // 4. 참고사항: 구축형 문구 불러오기 → 경고 없음
    await page.getByRole('button', { name: /기본 정보/ }).first().click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
    await acceptConfirmModal(page, '바꾸기');
    await page.waitForTimeout(500);
    expect('notes', await page.getByTestId('notes-mismatch-warning').count() === 0, '구축형 문구인데 불일치 경고가 보임');
    // 가견적 문구: 버튼 한 번으로 끝에 넣고, 넣은 뒤에는 버튼이 꺼진다
    const estimateBtn = page.locator('[data-optional-note="estimate"]');
    await estimateBtn.click();
    await page.waitForTimeout(300);
    expect('notes', await estimateBtn.isDisabled(), '가견적 문구를 넣은 뒤에도 버튼이 켜져 있음');
    expect('notes', await page.getByTestId('notes-mismatch-warning').count() === 0, '가견적 문구를 넣자 불일치 경고가 보임');

    // 5. 미리보기와 PDF 캡처용 렌더
    for (const [key, root] of [['screen', '#preview-panel'], ['pdfView', '#pdf-preview-panel .qd-paper']]) {
      const v = await readPaper(page, root);
      results.steps[key] = v;
      if (!v) { fail(key, `${root} 를 찾지 못함`); continue; }
      expect(key, v.title === '이폼사인 구축형 견적서', `제목 ${v.title}`);
      expect(key, v.headAmount === HEAD_AMOUNT, `머리 견적금액 ${v.headAmount}`);
      expect(key, v.headAmountLines === 1, `견적금액 줄이 ${v.headAmountLines}줄`);
      expect(key, v.headLayout === 'compact', `구축형 머리가 촘촘한 머리(A안)가 아님: ${v.headLayout}`);
      expect(key, !v.amountTwice, '견적금액이 머리와 총계 아래 두 곳에 있음');
      expect(key, v.projectStyle?.same && v.projectStyle?.first, `프로젝트명이 머리 표 첫 줄·고객사명과 같은 모양이 아님: ${JSON.stringify(v.projectStyle)}`);
      expect(key, norm(v.head).includes(PROJECT) && norm(v.head).includes('직불, 원청 기준에 따름'), `머리 칸에 프로젝트·대금지불조건이 없음: ${v.head}`);
      expect(key, !v.oldHeadBox, '별도 머리 상자(onprem-head)가 남아 있음');
      expect(key, JSON.stringify(v.headers) === JSON.stringify(['구분', '항목', '단위', '수량', '표준단가(원)', '할인율', '제안금액(원)', '비고']), `표 머리 ${v.headers}`);
      expect(key, v.laborHead === '구분 항목 등급 M/M 공급단가(원) 할인율 최종 공급가(원) 비고', `인건비 열 이름 행 ${v.laborHead}`);
      expect(key, v.grades.includes('특급'), `등급 칸 ${v.grades}`);
      expect(key, v.qtys.includes('2.5'), `M/M 소수 표시 ${v.qtys}`);
      expect(key, v.remarks.some(r => r.includes(REMARK_EM) && r.includes('- 운영계 구성') && !r.includes('!')), `비고 칸 ${v.remarks}`);
      expect(key, v.sectionNotes.length === 4, `구분 참고 문구 ${v.sectionNotes.length}개 (기대 4: 라이선스·3rd Party·인건비·테넌트)`);
      expect(key, (v.sectionNotes[0] ?? '').includes('서버(4Core)와 도메인') && (v.sectionNotes[1] ?? '').includes('NICE평가정보')
        && (v.sectionNotes[2] ?? '').includes('용역비') && (v.sectionNotes[3] ?? '').includes('매년 갱신'), `구분 참고 문구 ${v.sectionNotes}`);
      for (const want of [REMARK_EM, SECTION_EM]) {
        const em = v.emphasis.find(e => e.text === want);
        expect(key, em && em.color === EM_COLOR, `강조 ${want}: ${JSON.stringify(em)}`);
      }
      expect(key, JSON.stringify(v.cats) === JSON.stringify(['① 라이선스(영구)', '② 3rd Party', '③ 인건비', '④ 테넌트(연간)']), `구분 행 ${v.cats}`);
      expect(key, JSON.stringify(v.subs) === JSON.stringify([`① 소계 (VAT 별도) ${LICENSE_SUB}`, `② 소계 (VAT 별도) ${THIRD_SUB}`, `③ 소계 (VAT 별도) ${LABOR_SUB}`, `④ 소계 (VAT 별도, 연간) ${TENANT_SUB}`]), `소계 ${v.subs}`);
      expect(key, v.negotiableAmount === '협의 필요', `협의 필요 행 금액 ${v.negotiableAmount}`);
      expect(key, v.divisions.slice(0, 2).join(',') === '운영계,개발계', `구분 칸 ${v.divisions}`);
      expect(key, v.multiLineAmounts.length === 0, `두 줄로 꺾인 금액 칸 ${v.multiLineAmounts}`);
      expect(key, norm(v.sum).includes(`① + ② + ③ 합계 (VAT 별도) ${SUPPLY}원`), `합계 ${v.sum}`);
      expect(key, v.grand === `${GRAND}원`, `총계 ${v.grand}`);
      expect(key, v.annual === ANNUAL_LINE, `연간 테넌트 줄 ${v.annual}`);
      expect(key, v.listTotal === null && v.listDiscount === null, '정가 합계 표시를 끈 상태인데 정가 합계 줄이 보임');
      expect(key, !v.hasPayment, '결제 정보가 보임');
      expect(key, v.footer !== null && v.footer !== 'general', `하단 ${v.footer} (F1 이어야 함)`);
      const notes = v.notes.join('\n');
      expect(key, notes.includes(`『${PROJECT}』`), '참고사항에 프로젝트명이 없음');
      expect(key, notes.includes(MAINT_LINE), `참고사항에 유지보수 문구(${MAINT_LINE}) 없음`);
      expect(key, !notes.includes(OLD_ANNUAL), `참고사항에 옛 연간 유지보수비 ${OLD_ANNUAL} 가 남음`);
      expect(key, v.sectionNotes.join('\n').includes(TENANT_NOTE), '테넌트 구분 참고에 별도 비용 안내가 없음');
      expect(key, !/\{[^}]+\}/.test(notes), '참고사항에 바뀌지 않은 자리표시자가 남음');
      expect(key, notes.includes('가견적'), '참고사항에 가견적 문구가 없음');
      // 라이선스 성격·3rd Party 안내는 구분 참고로 옮겼다: 아래 참고사항에 다시 나오면 안 되고, 구분 참고에 한 번씩만 있어야 한다
      for (const moved of ['사용권은 End-User에게', '공동인증서 툴킷', '한컴 컨버터', '서비스 제공사와 직접 계약']) {
        expect(key, !notes.includes(moved) && !notes.includes('End-User'), `참고사항에 구분 참고로 옮긴 문구(${moved})가 남음`);
        const inSec = v.sectionNotes.join('\n').split(moved).length - 1;
        expect(key, inSec === 1, `구분 참고의 「${moved}」 ${inSec}번 (기대 1)`);
      }
      expect(key, (v.sectionNotes[0] ?? '').includes('영구 라이선스이며, 사용권은 End-User에게'), '라이선스 구분 참고 첫 줄');
      expect(key, (v.sectionNotes[1] ?? '').includes('직접 계약해야'), '3rd Party 구분 참고에 직접 계약 문구 없음');
    }
    await page.locator('#preview-panel').first().screenshot({ path: join(OUT, 'onprem-preview.png') });

    // 머리 높이 비교: 같은 견적을 일반 견적서로 바꿨을 때 품목 표 시작 위치(용지 위에서 px)
    await page.getByRole('button', { name: /옵션/ }).first().click();
    await page.locator('[data-branding="default"]').click();
    await acceptConfirmModal(page, '그대로 두고 바꾸기');
    await page.waitForTimeout(500);
    const saasTop = await page.evaluate(() => {
      const paper = document.querySelector('#pdf-preview-panel .qd-paper');
      return Math.round(paper.querySelector('table.qd-items').getBoundingClientRect().top - paper.getBoundingClientRect().top);
    });
    await page.locator('[data-branding="onprem"]').click();
    await acceptConfirmModal(page, '그대로 두고 바꾸기');
    await page.waitForTimeout(500);
    // 정가 합계 표시 켜기(옵션 탭) → 합계 위 두 줄
    await page.getByLabel('정가 합계 표시').check({ force: true });
    await page.waitForTimeout(400);
    for (const [key, root] of [['listOnScreen', '#preview-panel'], ['listOnPdfView', '#pdf-preview-panel .qd-paper']]) {
      const v = await readPaper(page, root);
      results.steps[key] = v && { listTotal: v.listTotal, listDiscount: v.listDiscount, grand: v.grand, annual: v.annual };
      expect(key, v?.listTotal === LIST_TOTAL, `정가 합계 줄 ${v?.listTotal}`);
      expect(key, v?.listDiscount === LIST_DISCOUNT, `할인 금액 줄 ${v?.listDiscount}`);
      expect(key, v?.grand === `${GRAND}원`, `정가 합계를 켜자 총계가 바뀜 ${v?.grand}`);
    }
    results.steps.headHeight = { onpremTableTop: results.steps.pdfView?.tableTop, saasTableTop: saasTop, diff: (results.steps.pdfView?.tableTop ?? 0) - saasTop };
    // 목표(2026-12-15 머리 재구성): 구축형 머리(용지 위 여백·표 위 여백 제외)가 일반 견적서 3칸 머리보다 40% 이상 낮다
    const headOf = top => top - 44 - 24;
    results.steps.headHeight.onpremHead = headOf(results.steps.pdfView?.tableTop ?? 9999);
    results.steps.headHeight.saasHead = headOf(saasTop);
    results.steps.headHeight.reductionPct = +((1 - results.steps.headHeight.onpremHead / results.steps.headHeight.saasHead) * 100).toFixed(1);
    expect('headHeight', results.steps.headHeight.reductionPct >= 40, `구축형 머리 감소 ${results.steps.headHeight.reductionPct}% (40% 이상이어야 함)`);

    // 6. PDF 저장 → 파일 이름·글자 대조
    const pdfFile = join(OUT, 'onprem.pdf');
    const dl = await downloadTo(page, async () => {
      await page.locator('button[title="PDF / 인쇄"]').click();
      const modal = page.getByTestId('notes-mismatch-modal');
      if (await modal.waitFor({ timeout: 2000 }).then(() => true, () => false)) fail('pdf', '구축형 문구인데 저장 직전 확인창이 뜸');
    }, pdfFile, 240000);
    const pages = pdfPagesPng(pdfFile, join(OUT, 'onprem-pdf'));
    const text = norm(pdfText(pdfFile).join('\n'));
    results.steps.pdf = { name: dl.name, pages };
    expect('pdf', dl.name.includes('구축형 견적서'), `PDF 파일 이름 ${dl.name}`);
    for (const want of ['이폼사인 구축형 견적서', '이억구천칠백만', GRAND, SUPPLY, '협의 필요', PROJECT, '총계 (VAT 포함)', '연 12% 적용', REMARK_EM, SECTION_EM, '특급', '최종 공급가',
      '연간 테넌트 사용료', TENANT_SUB, '매년', '정가 합계', '640,000,000', '370,000,000', '가견적', 'NICE평가정보']) {
      expect('pdf', text.includes(want), `PDF 글자에 ${want} 없음`);
    }

    // 7. PNG 저장
    const png = await downloadTo(page, () => page.locator('button[title="PNG 이미지로 저장"]').click(), join(OUT, 'onprem.png'), 240000);
    results.steps.png = { name: png.name };
    expect('png', png.name.includes('구축형 견적서') && png.name.endsWith('.png'), `PNG 파일 이름 ${png.name}`);

    // 8. 새로고침: 프로젝트명(고객 값)은 비고, 견적서 종류·유지보수 설정은 유지
    await page.waitForTimeout(800);
    await page.reload();
    await page.getByRole('button', { name: /기본 정보/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => {
      const raw = JSON.parse(localStorage.getItem('eformsign_quote_simple_contacts_v2_ascii') || '{}');
      return { branding: raw.meta?.brandingMode, rate: raw.meta?.maintenanceRate, listTotal: raw.meta?.showListPriceTotal };
    });
    const skipTour = page.getByText('건너뛰기').first();
    if (await skipTour.isVisible().catch(() => false)) await skipTour.click();
    await page.getByRole('button', { name: /기본 정보/ }).first().click();
    await page.waitForTimeout(400);
    const projectAfter = await page.locator('#onprem-project-name').inputValue({ timeout: 5000 }).catch(() => null);
    results.steps.reload = { ...after, projectAfter };
    expect('reload', after.branding === 'onprem', `새로고침 뒤 견적서 종류 ${after.branding}`);
    expect('reload', after.rate === 12, `새로고침 뒤 유지보수 요율 ${after.rate} (12 유지)`);
    expect('reload', after.listTotal === true, `새로고침 뒤 정가 합계 표시 ${after.listTotal} (켜짐 유지)`);
    expect('reload', projectAfter === '', `새로고침 뒤 프로젝트명 ${projectAfter} (비어야 함)`);

    expect('errors', pageErrors.length === 0, `페이지 오류 ${pageErrors.join(' | ')}`);
    await ctx.close();
  } finally {
    await browser.close();
  }
} finally {
  vite.stop();
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 1));
}
if (results.failures.length) { console.error('FAIL', results.failures); process.exit(1); }
console.log('OK onprem');
