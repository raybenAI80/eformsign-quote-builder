// 편집기의 모달·알림을 하나씩 띄워 캡처한다(디자인 전후 비교용). 저장소 파일은 바꾸지 않는다.
// 사용: node tools/capture-editor-dialogs.mjs --base http://localhost:3011 --out <폴더> [--tag before|after]
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { loadPlaywright, launchBrowser, openAndFill, acceptConfirmModal } from './lib/quote-driver.mjs';

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > -1 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:3011');
const out = arg('out', '.work/editor-dialogs');
const tag = arg('tag', 'shot');
const M = join(out, 'modals'), N = join(out, 'notices');
mkdirSync(M, { recursive: true }); mkdirSync(N, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
const wait = (p, ms) => p.waitForTimeout(ms);
const tab = async (page, name) => { await page.locator('[data-tour="step-bar"] button', { hasText: name }).first().click(); await wait(page, 500); };
const save = async (page, dir, name) => { await page.screenshot({ path: join(dir, `${name}-${tag}.png`) }); console.log('saved', dir, name); };
const step = async (name, fn) => { try { await fn(); } catch (e) { console.log('SKIP', name, String(e).split('\n')[0]); } };
try {
  // 로그인 화면(우회 없이)
  await step('login', async () => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await ctx.newPage();
    await page.goto(base); await wait(page, 2500);
    await save(page, N, 'n01-login');
    await ctx.close();
  });
  const { ctx, page } = await openAndFill(browser, base, {});
  page.on('dialog', d => { console.log('native dialog:', d.type(), d.message().slice(0, 60)); d.accept(); });
  // 토스트(품목 추가 직후)
  await step('toast', async () => {
    await tab(page, '항목');
    await page.locator('main button', { hasText: /추가/ }).first().click();
    await wait(page, 400);
    await save(page, N, 'n02-toast-success');
  });
  await wait(page, 4500);
  await step('reset-confirm', async () => {
    await page.locator('button[title="초기화"]').click(); await wait(page, 500);
    await save(page, M, 'm01-reset-confirm');
    await page.getByRole('button', { name: /취소/ }).first().click(); await wait(page, 300);
  });
  await step('multi-quote', async () => {
    await page.locator('button[title^="멀티 견적"]').click(); await wait(page, 600);
    await save(page, M, 'm02-multi-quote-empty');
    await page.locator('input[placeholder^="견적서 이름"]').fill('한빛물산 문서 2천건');
    await page.locator('input[placeholder^="견적서 이름"]').press('Enter'); await wait(page, 600);
    await save(page, M, 'm03-multi-quote-saved');
    const box = page.locator('input[type="checkbox"]').first();
    if (await box.isVisible().catch(() => false)) { await box.check().catch(() => {}); await wait(page, 300); await save(page, M, 'm04-multi-quote-checked'); }
    await page.getByRole('button', { name: '닫기' }).first().click(); await wait(page, 300);
  });
  await step('pdf-menu', async () => {
    await page.locator('[data-tour="header-actions"] button').last().click(); await wait(page, 500);
    await save(page, M, 'm05-pdf-menu');
    await page.keyboard.press('Escape'); await page.mouse.click(700, 500); await wait(page, 300);
  });
  await step('category-editor', async () => {
    await tab(page, '항목');
    await page.locator('button[title="카테고리 라벨 편집"]').click(); await wait(page, 500);
    await save(page, M, 'm06-category-labels');
    await page.keyboard.press('Escape');
    await page.mouse.click(10, 990); await wait(page, 300);
  });
  await step('template-load', async () => {
    await tab(page, '기록');
    await page.locator('input[placeholder^="템플릿 이름"]').fill('SaaS 기본 견적');
    await page.locator('button', { hasText: '템플릿 저장' }).first().click(); await wait(page, 600);
    await save(page, N, 'n03-history-after-save');
    await tab(page, '옵션 설정');
    await page.locator('main', { hasText: '견적 템플릿' }).locator('text=SaaS 기본 견적').first().click(); await wait(page, 500);
    await save(page, M, 'm07-template-load');
    await page.getByRole('button', { name: '취소' }).last().click(); await wait(page, 300);
  });
  await step('notes-mismatch-inline', async () => {
    await tab(page, '기본 정보');
    await page.locator('main button', { hasText: '충전형 문구 불러오기' }).first().click(); await wait(page, 800);
    await acceptConfirmModal(page, '바꾸기');
    const warn = page.locator('[data-testid="notes-mismatch-warning"], [data-testid="notes-mixed-info"]').first();
    await warn.scrollIntoViewIfNeeded(); await wait(page, 300);
    await warn.screenshot({ path: join(N, `n04-notes-warning-${tag}.png`) }); console.log('saved n04');
  });
  await step('notes-mismatch-modal', async () => {
    await tab(page, '기록');
    await page.locator('button', { hasText: '현재 버전 저장' }).first().click(); await wait(page, 600);
    await save(page, M, 'm08-notes-mismatch');
    await page.keyboard.press('Escape'); await wait(page, 300);
  });
  await ctx.close();
} finally {
  await browser.close();
}
