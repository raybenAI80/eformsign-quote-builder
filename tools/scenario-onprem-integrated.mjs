// 구축형 견적서 + 편집기 개편 통합 시나리오(사람이 캡처를 보고 판정하는 보조 도구).
// 새 브라우저 프로필에서 처음부터: 구축형 선택 → 직인 시험 이미지 업로드 → 프로젝트명 → 라이선스 2행·인건비 2행(등급·M/M·비고·「!」 강조)
// → 미리보기 → PDF·PNG 저장 → 멀티 견적 저장·초기화·불러오기 → 새로고침(다시 열기) 후 상태.
// 단계마다 <출력 폴더>/NN-*.png 와 state.json 을 남긴다. 판정 기준은 캡처를 확대해 보는 사람에게 있고, 이 도구는 기계로 읽을 수 있는 값만 모은다.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node tools/scenario-onprem-integrated.mjs --base http://localhost:3011 --out .work/scenario --seal <png>
// 개발 서버가 떠 있어야 한다. 견적 값은 모두 가상 값이다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, launchBrowser, fillBasic, fillSales, downloadTo, dismissOnboarding, runPython, acceptConfirmModal } from './lib/quote-driver.mjs';

const arg = (name, def) => { const i = process.argv.indexOf(`--${name}`); return i > -1 ? process.argv[i + 1] : def; };
const BASE = arg('base', 'http://localhost:3011');
const OUT = resolve(arg('out', '.work/scenario'));
const SEAL = resolve(arg('seal', join(OUT, 'test-seal.png')));
mkdirSync(OUT, { recursive: true });
const PROJECT = '가상 통합 전자계약 구축';
const state = { steps: {}, consoleErrors: [], pageErrors: [] };
const shot = (page, name, locator) => (locator ?? page).screenshot({ path: join(OUT, name), ...(locator ? {} : { fullPage: false }) });

const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') state.consoleErrors.push(m.text()); });
  page.on('pageerror', e => state.pageErrors.push(String(e)));
  page.on('dialog', d => d.accept());
  await page.goto(`${BASE}/?bypass-auth`);
  await dismissOnboarding(page);
  await page.waitForTimeout(400);
  await shot(page, '00-start.png');

  // 1. 옵션: 구축형 선택, 직인 표시 + 시험 이미지 업로드
  await page.getByRole('button', { name: /옵션/ }).first().click();
  await page.waitForTimeout(400);
  await page.locator('[data-branding="onprem"]').click();
  await acceptConfirmModal(page, '그대로 두고 바꾸기');
  await page.waitForTimeout(400);
  const seal = page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first();
  await seal.scrollIntoViewIfNeeded();
  await shot(page, '01a-seal-hidden.png', seal);
  await seal.locator('button', { hasText: '직인 표시' }).click();
  await page.waitForTimeout(300);
  await shot(page, '01b-seal-stamped-upload.png', seal);
  await seal.locator('input[type="file"]').setInputFiles(SEAL);
  await page.waitForTimeout(800);
  await shot(page, '01c-seal-uploaded.png', seal);
  state.steps.seal = await seal.evaluate(el => ({
    pressed: [...el.querySelectorAll('button[aria-pressed]')].map(b => `${b.innerText.trim()}=${b.getAttribute('aria-pressed')}`),
    icons: el.querySelectorAll('button[aria-pressed] svg').length,
    emoji: /[\u{1F300}-\u{1FAFF}]/u.test(el.innerText),
  }));
  await page.locator('[data-branding="onprem"]').locator('xpath=ancestor::section[1]').screenshot({ path: join(OUT, '01d-branding-onprem.png') });

  // 2. 기본 정보: 고객·영업 담당·프로젝트명·구축형 참고사항
  await fillBasic(page, '(주)가상통합');
  await fillSales(page);
  await page.locator('#onprem-project-name').fill(PROJECT);
  await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
  await acceptConfirmModal(page, '바꾸기');
  await page.waitForTimeout(500);
  await shot(page, '02-basic.png');

  // 3. 항목: 라이선스 2행(운영계·개발계), 인건비 2행(등급·M/M·단가·비고)
  await page.getByRole('button', { name: /항목/ }).first().click();
  await page.waitForTimeout(400);
  for (const key of ['onpremLicenseProd', 'onpremLicenseDev', 'onpremIntegration', 'onpremIntegration']) {
    await page.locator(`[data-quick-add="${key}"]`).click();
    await page.waitForTimeout(300);
  }
  await page.locator('xpath=//span[normalize-space()="수량"]/following::input[1]').first().fill('2');
  const pct = page.locator('input[pattern="[0-9]*"]');
  await pct.nth(0).fill('50');
  await pct.nth(1).fill('85');
  const checks = page.locator('[data-testid="onprem-row-fields"] input[type="checkbox"]');
  for (const i of [2, 3]) if (await checks.nth(i).isChecked()) await checks.nth(i).uncheck();
  const price = page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]');
  await page.getByTestId('onprem-grade').nth(0).fill('특급');
  await page.getByTestId('onprem-mm').nth(0).fill('1.5');
  await price.nth(2).fill('15000000');
  await page.getByTestId('onprem-grade').nth(1).fill('중급');
  await page.getByTestId('onprem-mm').nth(1).fill('6');
  await price.nth(3).fill('9000000');
  await page.getByTestId('onprem-remark').nth(0).fill('! 이중화 서버 기준\n- 운영계 구성');
  await page.getByTestId('onprem-remark').nth(3).fill('* 비상주 개발\n! 요구사항 확정 후 재산정');
  await page.waitForTimeout(600);
  await shot(page, '03a-items-top.png');
  await page.getByTestId('onprem-remark').nth(3).scrollIntoViewIfNeeded();
  await shot(page, '03b-items-labor.png');

  // 4. 미리보기(화면 오른쪽 + PDF 렌더용 용지)
  const preview = await page.evaluate(() => {
    const p = document.querySelector('#pdf-preview-panel .qd-paper');
    const t = s => p?.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    return {
      title: t('.qd-title, .qd-thin-t'),
      project: t('[data-testid="onprem-project"]'),
      payment: t('[data-testid="onprem-payment"]'),
      headAmount: t('[data-testid="quote-head-amount"]'),
      subs: [...(p?.querySelectorAll('tr.qd-op-sub') ?? [])].map(tr => tr.textContent.replace(/\s+/g, ' ').trim()),
      grand: t('[data-testid="onprem-grand-total"]'),
      sealImg: p?.querySelectorAll('.qd-seal-img').length ?? 0,
      emphasis: [...(p?.querySelectorAll('.qd-em') ?? [])].map(e => e.textContent.trim()),
    };
  });
  state.steps.preview = preview;
  await page.locator('#preview-panel').first().screenshot({ path: join(OUT, '04-preview.png') });

  // 5. PDF 저장, 6. PNG 저장
  const pdf = join(OUT, 'scenario.pdf');
  state.steps.pdf = await downloadTo(page, async () => {
    await page.locator('button[title="PDF / 인쇄"]').click();
    const modal = page.getByRole('dialog');
    if (await modal.waitFor({ timeout: 2500 }).then(() => true, () => false)) await modal.getByRole('button', { name: '그대로 저장' }).click().catch(() => {});
  }, pdf, 240000);
  await page.waitForTimeout(800);
  await shot(page, '05-after-pdf.png');
  const r = runPython([join('tools', 'inspect-pdf.py'), pdf, '--png-all', join(OUT, 'pdf-pages'), '--find', PROJECT, '이중화 서버 기준', '총계']);
  state.steps.pdfInspect = (r.stdout ?? '').trim().split('\n').slice(-8);
  const png = join(OUT, 'scenario.png');
  state.steps.png = await downloadTo(page, () => page.locator('button[title="PNG 이미지로 저장"]').click(), png, 240000);
  await page.waitForTimeout(800);
  await shot(page, '06-after-png.png');

  // 7. 멀티 견적: 저장 → 초기화 → 불러오기
  await page.getByRole('button', { name: /멀티 견적/ }).first().click();
  await page.getByPlaceholder(/견적서 이름/).fill('통합 시나리오 구축형');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.waitForTimeout(600);
  await shot(page, '07a-multi-saved.png');
  await page.getByRole('button', { name: '닫기' }).click();
  await page.locator('button[title="초기화"]').click();
  await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^초기화$|계속|확인/ }).last().click().catch(() => {});
  await page.waitForTimeout(600);
  state.steps.afterReset = await page.evaluate(() => ({ items: document.querySelectorAll('#pdf-preview-panel table.qd-items tbody tr').length, title: document.querySelector('#pdf-preview-panel .qd-title, #pdf-preview-panel .qd-thin-t')?.textContent?.trim() }));
  await shot(page, '07b-after-reset.png');
  await page.getByRole('button', { name: /멀티 견적/ }).first().click();
  await page.locator('ul > li', { hasText: '통합 시나리오 구축형' }).getByRole('button', { name: '불러오기' }).click();
  await page.waitForTimeout(400);
  const cont = page.getByRole('button', { name: /계속|불러오기|확인/ }).last();
  if (await cont.isVisible().catch(() => false)) await cont.click().catch(() => {});
  await page.waitForTimeout(800);
  if (await page.getByRole('button', { name: '닫기' }).isVisible().catch(() => false)) await page.getByRole('button', { name: '닫기' }).click();
  await page.waitForTimeout(400);
  const readState = () => page.evaluate(() => {
    const p = document.querySelector('#pdf-preview-panel .qd-paper');
    const t = s => p?.querySelector(s)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
    return { title: t('.qd-title, .qd-thin-t'), project: t('[data-testid="onprem-project"]'), grand: t('[data-testid="onprem-grand-total"]'), sealImg: p?.querySelectorAll('.qd-seal-img').length ?? 0, rows: p?.querySelectorAll('table.qd-op tbody tr').length ?? 0 };
  });
  state.steps.afterLoad = await readState();
  await shot(page, '07c-after-load.png');

  // 8. 새로고침(다시 열기) 후 상태
  await page.reload();
  await page.getByRole('button', { name: /기본 정보/ }).first().waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(1500);
  state.steps.afterReload = await readState();
  await shot(page, '08-after-reload.png');
} finally {
  await browser.close();
  writeFileSync(join(OUT, 'state.json'), JSON.stringify(state, null, 2));
  console.log(JSON.stringify(state, null, 2));
}
