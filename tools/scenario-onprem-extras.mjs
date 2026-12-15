// 구축형 견적서 추가 기능(2026-12-15) 브라우저 시나리오와 측정.
// 전체(--mode full): 구축형 → 유지보수 12% → 대금지불조건 선택 → 「이중화+재해복구」 → 인건비 1행 → 테넌트 1행 → 3rd Party 1행
//   → 구축형 참고사항 + 가견적 문구 → PDF(정가 합계 끔) → 정가 합계 켜기 → PDF(켬) → 멀티 견적 저장 → 정가 합계 끄기 → 불러오기(켜짐 복원)
//   → 새로고침(설정 유지) → 3rd Party 행 삭제 → PDF(3rd Party 없음). 직인은 숨김, 정가 합계 끔 상태에서 PNG 도 저장한다.
//   인건비 구분 참고 머리표(「-」)·인건비 열 이름 행과 표 머리의 열 위치·콘솔 오류 0 도 본다. 캡처와 PDF 는 <출력 폴더>에, 측정값은 results.json 에.
// 비교(--mode compare): 두 판(예: 기준 커밋과 이 브랜치)에 모두 있는 기능만 쓴다. 운영계·개발계 라이선스 + 인건비 1행 + 구축형 참고사항,
//   테넌트·3rd Party 없음, 정가 합계 끔 → 용지 높이·한 장 배율·PDF 쪽 크기를 잰다. 두 판 결과가 같아야 한다.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node tools/scenario-onprem-extras.mjs --base http://localhost:3041 --out .work/extras [--mode full|compare]
//   base 는 환경변수(.env)를 넣고 띄운 dev 서버여야 한다. 견적 값은 모두 가상 값이다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, launchBrowser, dismissOnboarding, fillBasic, fillSales, downloadTo, runPython, parseArgs, acceptConfirmModal } from './lib/quote-driver.mjs';

const { flags } = parseArgs(process.argv.slice(2), ['base', 'out', 'mode']);
const BASE = String(flags.base ?? 'http://localhost:3041').replace(/\/$/, '');
const OUT = resolve(String(flags.out ?? '.work/extras'));
const MODE = String(flags.mode ?? 'full');
mkdirSync(OUT, { recursive: true });
const results = { mode: MODE, base: BASE, steps: {}, failures: [] };
const expect = (key, cond, msg) => { if (!cond) results.failures.push(`${key}: ${msg}`); };

// exportPdf.ts 와 같은 값(measure-head-fit.mjs 와 같은 식): A4 210×297mm, 여백 2mm
const AVAIL_W = 206;
const AVAIL_H = 293;
const PT_PER_MM = 72 / 25.4;

const measure = page => page.evaluate(({ AVAIL_W, AVAIL_H, PT_PER_MM }) => {
  const paper = document.querySelector('#pdf-preview-panel .qd-paper');
  if (!paper) return null;
  const w = paper.offsetWidth;
  const h = paper.offsetHeight;
  const imgW = w / h > AVAIL_W / AVAIL_H ? AVAIL_W : AVAIL_H * (w / h);
  const ptPerPx = (imgW / w) * PT_PER_MM;
  const names = [...paper.querySelectorAll('table.qd-items td.qd-item > b')].filter(e => e.textContent.trim());
  const px = names.length ? Math.min(...names.map(e => parseFloat(getComputedStyle(e).fontSize))) : null;
  const t = sel => paper.querySelector(sel)?.innerText?.replace(/\s+/g, ' ').trim() ?? null;
  return {
    paperW: w,
    paperH: h,
    fitScale: +((imgW / AVAIL_W) * 100).toFixed(1),
    itemNamePt: px === null ? null : +(px * ptPerPx).toFixed(2),
    listTotal: t('[data-testid="onprem-list-total"]'),
    listDiscount: t('[data-testid="onprem-list-discount"]'),
    annual: t('[data-testid="onprem-annual"]'),
    grand: t('[data-testid="onprem-grand-total"]'),
    sum: t('[data-testid="onprem-sum"]'),
    subs: [...paper.querySelectorAll('table.qd-op tr.qd-op-sub')].map(tr => tr.innerText.replace(/\s+/g, ' ').trim()),
    head: t('[data-testid="quote-head-compact"]'),
    headers: [...paper.querySelectorAll('table.qd-op thead th')].map(th => th.innerText.trim()),
    laborHeadCells: paper.querySelector('table.qd-op tr.qd-op-lhead')?.children.length ?? null,
    licenseRows: [...paper.querySelectorAll('table.qd-op tbody tr')]
      .filter(tr => /On-premise \(4Core\)/.test(tr.querySelector('td.qd-item > b')?.textContent ?? ''))
      .map(tr => ({ div: tr.querySelector('td.qd-op-div')?.innerText.trim() ?? '', note: tr.querySelector('.qd-note')?.innerText.replace(/\s+/g, ' ').trim() ?? '' })),
    secNotes: [...paper.querySelectorAll('[data-testid="onprem-section-note"]')].map(td => td.innerText.replace(/\s+/g, ' ').trim()),
    refNotes: [...paper.querySelectorAll('.qd-notes p span')].map(e => e.textContent.trim()).filter(Boolean),
    // 인건비 열 이름 행 칸과 표 머리 칸의 글자 영역(좌우 여백 뺀 상자) 차이(px). 0 이면 같은 열 위치
    laborHeadOffsets: (() => {
      const box = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return [r.left + parseFloat(cs.paddingLeft), r.right - parseFloat(cs.paddingRight)]; };
      const ths = [...paper.querySelectorAll('table.qd-op thead th')];
      const tds = [...(paper.querySelector('table.qd-op tr.qd-op-lhead')?.children ?? [])];
      if (!tds.length || tds.length !== ths.length) return null;
      return tds.map((td, i) => { const a = box(td); const b = box(ths[i]); return [+(a[0] - b[0]).toFixed(1), +(a[1] - b[1]).toFixed(1)]; });
    })(),
  };
}, { AVAIL_W, AVAIL_H, PT_PER_MM });

/** PDF 쪽 수·쪽 크기(pt)·품목명 글자 크기(pt). pymupdf. */
function pdfFacts(file, needle) {
  const py = [
    'import sys,json,fitz',
    'd=fitz.open(sys.argv[1]);n=sys.argv[2];sz=[]',
    'for p in d:',
    '  for b in p.get_text("dict")["blocks"]:',
    '    for l in b.get("lines",[]):',
    '      for s in l["spans"]:',
    '        if n in s["text"]: sz.append(round(s["size"],2))',
    'print(json.dumps({"pages":len(d),"size":[[round(p.rect.width,1),round(p.rect.height,1)] for p in d],"itemNamePt":sz}))',
  ].join('\n');
  const r = runPython(['-I', '-c', py, file, needle]);
  if (r.status !== 0) throw new Error(`PDF 읽기 실패: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

const tab = async (page, name) => {
  await page.getByRole('button', { name }).first().click();
  await page.waitForTimeout(400);
};
const priceInputs = page => page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]');
const qtyInputs = page => page.locator('xpath=//span[normalize-space()="수량"]/following::input[1]');
const savePdf = async (page, file) => {
  const dl = await downloadTo(page, () => page.locator('button[title="PDF / 인쇄"]').click(), join(OUT, file), 240000).catch(async e => {
    await page.screenshot({ path: join(OUT, `fail-${file}.png`) }).catch(() => {});
    throw e;
  });
  return { name: dl.name, ...pdfFacts(join(OUT, file), 'On-premise (4Core)') };
};

const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  page.on('dialog', d => d.accept());
  await page.goto(`${BASE}/?bypass-auth`);
  await dismissOnboarding(page);
  await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
  await fillBasic(page, '(주)가상정보');
  await fillSales(page);

  await tab(page, /옵션/);
  await page.locator('[data-branding="onprem"]').click();
  await acceptConfirmModal(page, '그대로 두고 바꾸기');
  await page.waitForTimeout(400);
  await tab(page, /기본 정보/);
  await page.locator('#onprem-project-name').fill('가상 전자계약 플랫폼 구축');

  if (MODE === 'compare') {
    await tab(page, /항목/);
    for (const key of ['onpremLicenseProd', 'onpremLicenseDev', 'onpremIntegration']) {
      await page.locator(`[data-quick-add="${key}"]`).click();
      await page.waitForTimeout(300);
    }
    await qtyInputs(page).first().fill('2');
    await tab(page, /기본 정보/);
    await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
    await acceptConfirmModal(page, '바꾸기');
    await page.waitForTimeout(600);
    results.steps.compare = await measure(page);
    results.steps.comparePdf = await savePdf(page, 'compare.pdf');
  } else {
    // 1. 유지보수 요율 12%
    await tab(page, /옵션/);
    await page.getByTestId('onprem-maintenance').getByRole('button', { name: '12%', exact: true }).click();
    // 2. 대금지불조건 선택
    await tab(page, /기본 정보/);
    await page.getByTestId('onprem-payment-options').getByRole('button', { name: '현금 또는 원청 결제조건' }).click();
    results.steps.payment = await page.locator('#onprem-payment-terms').inputValue();
    expect('payment', results.steps.payment === '현금 또는 원청 결제조건', results.steps.payment);
    await page.getByTestId('onprem-payment-field').screenshot({ path: join(OUT, '01-payment-options.png') });
    // 3. 구성 한 번에 넣기: 이중화+재해복구
    await tab(page, /항목/);
    await page.locator('[data-onprem-layout="redundantDr"]').click();
    await page.waitForTimeout(400);
    await page.getByTestId('onprem-layouts').screenshot({ path: join(OUT, '02-layout-buttons.png') });
    const pct = page.locator('input[pattern="[0-9]*"]');
    await pct.nth(0).fill('50');
    await pct.nth(1).fill('85');
    await pct.nth(2).fill('50');
    // 4. 인건비 1행: 협의 필요 해제, 고급 3 M/M × 10,000,000
    await page.locator('[data-quick-add="onpremIntegration"]').click();
    await page.waitForTimeout(300);
    await page.locator('[data-testid="onprem-row-fields"] input[type="checkbox"]').last().uncheck();
    await page.getByTestId('onprem-grade').last().fill('고급');
    await page.getByTestId('onprem-mm').last().fill('3');
    await priceInputs(page).last().fill('10000000');
    // 5. 테넌트 1행: 100 × 150,000
    await page.locator('[data-quick-add="onpremTenant"]').click();
    await page.waitForTimeout(300);
    await priceInputs(page).last().fill('150000');
    await qtyInputs(page).last().fill('100');
    // 6. 3rd Party 1행: 15,000,000
    await page.locator('[data-quick-add="onpremThirdParty"]').click();
    await page.waitForTimeout(300);
    await priceInputs(page).last().fill('15000000');
    await page.waitForTimeout(300);
    await page.getByTestId('onprem-quick-add').screenshot({ path: join(OUT, '03-items-quick-add.png') });
    // 7. 참고사항: 구축형 문구 + 가견적 문구
    await tab(page, /기본 정보/);
    await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
    await acceptConfirmModal(page, '바꾸기');
    await page.waitForTimeout(400);
    await page.locator('[data-optional-note="estimate"]').click();
    await page.waitForTimeout(400);
    await page.locator('[data-optional-note="estimate"]').screenshot({ path: join(OUT, '04-estimate-note-button.png') });
    // 7-1. 직인 숨김(기본값이지만 명시적으로 고른다): 머리에 「(인)」+점선 「직인 생략」 표시
    await tab(page, /옵션/);
    await page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first().locator('button', { hasText: '숨김' }).click();
    await page.waitForTimeout(300);
    results.steps.sealMark = await page.evaluate(() => {
      const m = document.querySelector('#pdf-preview-panel [data-testid="seal-omit-mark"]');
      return m ? m.textContent.replace(/\s+/g, '') : null;
    });
    // 8. PDF(정가 합계 끔) + PNG
    results.steps.off = await measure(page);
    await page.locator('#preview-panel').first().screenshot({ path: join(OUT, '05-preview-list-off.png') });
    results.steps.offPdf = await savePdf(page, 'extras-list-off.pdf');
    const png = await downloadTo(page, () => page.locator('button[title="PNG 이미지로 저장"]').click(), join(OUT, 'extras-list-off.png'), 240000);
    results.steps.offPng = png.name;
    // 9. 정가 합계 켜기 → PDF(켬)
    await tab(page, /옵션/);
    await page.getByLabel('정가 합계 표시').check({ force: true });
    await page.waitForTimeout(400);
    await page.getByTestId('onprem-list-total-toggle').screenshot({ path: join(OUT, '06-list-total-toggle.png') });
    await page.getByTestId('onprem-maintenance').screenshot({ path: join(OUT, '06b-rate-chips.png') });
    results.steps.on = await measure(page);
    await page.locator('#preview-panel').first().screenshot({ path: join(OUT, '07-preview-list-on.png') });
    results.steps.onPdf = await savePdf(page, 'extras-list-on.pdf');
    // 10. 멀티 견적 저장 → 정가 합계 끄기 → 불러오기(켜짐으로 돌아와야 함)
    await page.getByRole('button', { name: /멀티 견적/ }).first().click();
    await page.getByPlaceholder(/견적서 이름/).fill('구축형 가상 견적');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: '닫기' }).click();
    await tab(page, /옵션/);
    await page.getByLabel('정가 합계 표시').uncheck({ force: true });
    await page.waitForTimeout(300);
    results.steps.beforeLoad = (await measure(page))?.listTotal ?? null;
    await page.getByRole('button', { name: /멀티 견적/ }).first().click();
    await page.locator('ul > li', { hasText: '구축형 가상 견적' }).getByRole('button', { name: '불러오기' }).click();
    const ok = page.getByRole('button', { name: '확인', exact: true });
    if (await ok.isVisible().catch(() => false)) await ok.click();
    await page.waitForTimeout(800);
    const closeBtn = page.getByRole('button', { name: '닫기' });
    if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click();
    results.steps.afterLoad = await measure(page);
    await page.locator('#preview-panel').first().screenshot({ path: join(OUT, '08-preview-after-load.png') });
    // 11. 새로고침
    await page.waitForTimeout(800);
    await page.reload();
    await page.getByRole('button', { name: /기본 정보/ }).first().waitFor({ state: 'visible', timeout: 30000 });
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' }); // 새로고침으로 사라진 알림 숨김을 다시 건다
    await page.waitForTimeout(800);
    results.steps.afterReload = {
      stored: await page.evaluate(() => {
        const raw = JSON.parse(localStorage.getItem('eformsign_quote_simple_contacts_v2_ascii') || '{}');
        return { listTotal: raw.meta?.showListPriceTotal, rate: raw.meta?.maintenanceRate, payment: raw.meta?.paymentTerms, branding: raw.meta?.brandingMode };
      }),
      view: await measure(page),
    };
    await page.locator('#preview-panel').first().screenshot({ path: join(OUT, '09-preview-after-reload.png') });
    // 12. 3rd Party 행 삭제 → PDF(3rd Party 없음, 정가 합계 켬 상태 유지)
    //   새로고침은 고객 값(고객사 4필드·프로젝트명)을 비운다(정상 동작). 비어 있으면 PDF 저장이 검증에서 멈추므로 다시 넣는다
    await fillBasic(page, '(주)가상정보');
    await tab(page, /기본 정보/);
    await page.locator('#onprem-project-name').fill('가상 전자계약 플랫폼 구축');
    await tab(page, /항목/);
    const names = page.locator('input[placeholder="항목명을 입력"]');
    const n = await names.count();
    for (let i = 0; i < n; i++) {
      if ((await names.nth(i).inputValue()).includes('PKI')) { await names.nth(i).locator('xpath=following-sibling::button[@title="삭제"]').click(); break; }
    }
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, '10-after-delete-3rd-party.png') });
    results.steps.no3p = await measure(page);
    // 항목 탭을 아래로 내린 상태면 PDF 버튼이 눌리지 않는다. 맨 위로 올리고 저장한다
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelectorAll('*').forEach(el => { if (el.scrollTop) el.scrollTop = 0; }); });
    await tab(page, /기본 정보/);
    results.steps.no3pPdf = await savePdf(page, 'extras-no-3rd-party.pdf');

    const S = results.steps;
    expect('off', S.off?.listTotal === null && S.off?.annual === '연간 테넌트 사용료 (VAT 별도) 15,000,000원 / 매년', `끔: ${S.off?.listTotal} / ${S.off?.annual}`);
    // 운영계 2억×2×50%=2억, 개발계 2억×15%=3천만, 재해복구 2억×50%=1억 → 3.3억, 3rd Party 1.5천만, 인건비 3천만 → 합계 3.75억, 총계 4.125억
    expect('off', S.off?.grand === '412,500,000원', `총계 ${S.off?.grand}`);
    expect('on', S.on?.listTotal === '정가 합계 845,000,000원', `정가 합계 ${S.on?.listTotal}`);
    expect('on', S.on?.listDiscount === '할인 금액 (56%) -470,000,000원', `할인 금액 ${S.on?.listDiscount}`);
    expect('on', S.on?.grand === S.off?.grand, '정가 합계를 켜자 총계가 바뀜');
    expect('load', S.beforeLoad === null, `불러오기 전에 끈 정가 합계가 보임 ${S.beforeLoad}`);
    expect('load', S.afterLoad?.listTotal === S.on?.listTotal, `불러오기 뒤 정가 합계 ${S.afterLoad?.listTotal}`);
    expect('reload', S.afterReload.stored.listTotal === true && S.afterReload.stored.rate === 12 && S.afterReload.stored.branding === 'onprem', JSON.stringify(S.afterReload.stored));
    // 구성 버튼: 하위 구성 5줄은 운영계 행에만, 개발계·재해복구 은 「운영계와 같은 구성」 한 줄
    const lic = S.off?.licenseRows ?? [];
    expect('layout', lic.length === 3 && lic[0].div === '운영계' && lic[0].note.includes('HTML5 Viewer'), `운영계 행 ${JSON.stringify(lic[0])}`);
    expect('layout', lic.slice(1).every(r => r.note === '운영계와 같은 구성') && lic.slice(1).map(r => r.div).join() === '개발계,재해복구', `개발계·재해복구 행 ${JSON.stringify(lic.slice(1))}`);
    // 비고가 하나도 없으면 비고 열을 숨긴다(머리글·인건비 열 이름 행 모두)
    expect('remark', !S.off?.headers.includes('비고') && S.off?.headers.length === 7, `표 머리 ${S.off?.headers}`);
    expect('remark', S.off?.laborHeadCells === 7, `인건비 열 이름 행 칸 수 ${S.off?.laborHeadCells}`);
    // 구축형 기본 문구: 영문 뒤 조사를 붙여 쓴다
    expect('copy', S.off?.secNotes.some(n => n.includes('카카오 알림톡/SMS는 NHN Cloud를 권장합니다.')), `3rd Party 문구 ${S.off?.secNotes}`);
    expect('copy', S.off?.secNotes.some(n => n.includes('새 Account로 추가하려면')), 'Account 문구');
    // 참고사항 나눔: 라이선스 성격은 라이선스 구분 참고, 3rd Party 계약·구매 안내는 3rd Party 구분 참고, 아래 참고사항에는 견적 참조 사항만
    expect('split', (S.off?.secNotes[0] ?? '').includes('영구 라이선스이며, 사용권은 End-User에게'), `라이선스 구분 참고 ${S.off?.secNotes[0]}`);
    expect('split', ['직접 계약해야', '공동인증서 툴킷', '한컴 컨버터'].every(w => (S.off?.secNotes[1] ?? '').includes(w)), `3rd Party 구분 참고 ${S.off?.secNotes[1]}`);
    expect('split', !(S.off?.refNotes ?? []).join('\n').includes('End-User'), `참고사항에 End-User 문구가 남음 ${S.off?.refNotes}`);
    expect('split', (S.off?.refNotes ?? []).some(n => n.includes('가견적')), '참고사항에 가견적 문구 없음');
    expect('pdf', S.offPdf.pages === 1 && S.onPdf.pages === 1, `쪽 수 ${S.offPdf.pages}/${S.onPdf.pages}`);
    expect('png', /\.png$/i.test(S.offPng ?? ''), `PNG ${S.offPng}`);
    expect('seal', S.sealMark === '(인)직인생략', `직인 숨김 표시 ${S.sealMark}`);
    // 인건비 구분 참고도 다른 구분처럼 「-」로 시작한다
    expect('copy', (S.off?.secNotes[2] ?? '').startsWith('- 본 용역비'), `인건비 구분 참고 ${S.off?.secNotes[2]}`);
    // 인건비 열 이름 행의 각 칸이 표 머리 같은 칸과 같은 열 위치(왼쪽 글은 왼쪽 끝, 오른쪽 글은 오른쪽 끝 0.5px 안)
    const offs = S.off?.laborHeadOffsets ?? [];
    expect('align', offs.length === 7 && offs.every(([l, r]) => Math.abs(l) <= 0.5 && Math.abs(r) <= 0.5), `열 이름 행 위치 차이 ${JSON.stringify(offs)}`);
    expect('no3p', S.no3pPdf.pages === 1 && !(S.no3p?.secNotes ?? []).join('').includes('한컴 컨버터'), `3rd Party 없음 ${S.no3pPdf.pages}쪽 ${S.no3p?.secNotes}`);
  }
  expect('errors', errors.length === 0, errors.join(' | '));
  await ctx.close();
} finally {
  await browser.close();
  writeFileSync(join(OUT, `results-${MODE}.json`), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 1));
}
if (results.failures.length) { console.error('FAIL', results.failures); process.exit(1); }
console.log(`OK scenario-onprem-extras ${MODE}`);
