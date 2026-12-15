// 편집기 주요 화면을 캡처한다(디자인 전후 비교용). 저장소 파일은 바꾸지 않는다.
// 사용: node --env-file=<.env> tools/capture-editor-screens.mjs <출력 폴더> [포트]
import { join, dirname } from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, launchBrowser, startVite, openAndFill, dismissOnboarding } from './lib/quote-driver.mjs';

const OUT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', '.work', 'editor-shots');
const port = Number(process.argv[3] || 3011);
mkdirSync(OUT, { recursive: true });
const { base, stop } = await startVite(port);
const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
const shot = async (page, name, opts = {}) => { await page.screenshot({ path: join(OUT, name), ...opts }); console.log('saved', name); };
const tab = async (page, name) => { await page.locator('[data-tour="step-bar"] button', { hasText: name }).first().click(); await page.waitForTimeout(600); };
const mainShot = async (page, name) => {
  const main = page.locator('main').first();
  await main.evaluate(el => { el.scrollTop = 0; });
  await page.waitForTimeout(200);
  await main.screenshot({ path: join(OUT, name) });
  console.log('saved', name);
};
try {
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await page.goto(`${base}/?bypass-auth`);
    await page.getByRole('button', { name: /기본 정보/ }).first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(1600);
    await shot(page, '00-tour.png');
    await dismissOnboarding(page).catch(() => {});
    await page.waitForTimeout(500);
    await shot(page, '01-empty.png');
    await ctx.close();
  }
  const { ctx, page } = await openAndFill(browser, base, {});
  await shot(page, '02-filled.png');
  for (const [label, file] of [['옵션 설정', '10-options'], ['기본 정보', '11-basic'], ['항목', '12-items'], ['기록', '13-history']]) {
    await tab(page, label);
    await shot(page, `${file}.png`);
    await mainShot(page, `${file}-full.png`);
  }
  // 구축형 선택 상태
  await tab(page, '옵션 설정');
  await page.locator('main button', { hasText: '구축형 견적서' }).first().click();
  await page.waitForTimeout(900);
  await shot(page, '20-onprem-options.png');
  await mainShot(page, '20-onprem-options-full.png');
  await tab(page, '항목');
  await shot(page, '21-onprem-items.png');
  await mainShot(page, '21-onprem-items-full.png');
  await tab(page, '기본 정보');
  await mainShot(page, '22-onprem-basic-full.png');
  await tab(page, '옵션 설정');
  await page.locator('main button', { hasText: '일반 견적서' }).first().click();
  await page.waitForTimeout(600);
  // 멀티 견적 목록
  await page.locator('button[title^="멀티 견적"]').click();
  await page.waitForTimeout(900);
  await shot(page, '30-multi-quote.png');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  const closeBtn = page.getByRole('button', { name: /닫기|×/ }).first();
  if (await closeBtn.isVisible().catch(() => false)) { await closeBtn.click().catch(() => {}); await page.waitForTimeout(400); }
  const caret = page.locator('[data-tour="header-actions"] button').last();
  await caret.click(); await page.waitForTimeout(600);
  await shot(page, '31-pdf-menu.png');
  await page.keyboard.press('Escape'); await page.mouse.click(700, 500); await page.waitForTimeout(300);
  await page.locator('button[title="초기화"]').click(); await page.waitForTimeout(600);
  await shot(page, '32-reset-confirm.png');
  await page.getByRole('button', { name: /취소/ }).first().click().catch(() => {});
  await page.waitForTimeout(300);
  await page.setViewportSize({ width: 1100, height: 1000 });
  await page.waitForTimeout(900);
  await tab(page, '항목');
  await shot(page, '41-items-1100.png');
  await ctx.close();
} finally {
  await browser.close();
  stop();
}
