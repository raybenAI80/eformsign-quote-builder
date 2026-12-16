// 구축형 머리 직인 생략 레이어(「(인)」 위 점선 네모) 확대 캡처와 겹침 측정.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node tools/shot-onprem-seal-layer.mjs --base http://localhost:3151 --out .work/final
//   base 는 환경변수(.env)를 넣고 띄운 dev 서버. 측정: 네모 크기, 머리 높이, 위아래 줄 글자와 겹치는 글자 상자 목록.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, launchBrowser, dismissOnboarding, fillBasic, fillSales, parseArgs, acceptConfirmModal } from './lib/quote-driver.mjs';

const { flags } = parseArgs(process.argv.slice(2), ['base', 'out']);
const BASE = String(flags.base ?? 'http://localhost:3041').replace(/\/$/, '');
const OUT = resolve(String(flags.out ?? '.work/seal-layer'));
mkdirSync(OUT, { recursive: true });
const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
let res;
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/?bypass-auth`);
  await dismissOnboarding(page);
  await fillBasic(page, '(주)가상정보');
  await fillSales(page);
  await page.getByRole('button', { name: /옵션/ }).first().click();
  await page.locator('[data-branding="onprem"]').click();
  await acceptConfirmModal(page, '그대로 두고 바꾸기');
  await page.waitForTimeout(500);
  const head = page.locator('#preview-panel [data-testid="quote-head-compact"]').first();
  res = await head.evaluate(root => {
    const box = root.querySelector('[data-testid="seal-omit-mark"] .qd-hd-omit');
    if (!box) return { box: null };
    const b = box.getBoundingClientRect();
    const hits = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (box.contains(n) || !n.textContent.trim() || n.parentElement.closest('[data-testid="seal-omit-mark"]')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const q of r.getClientRects()) {
        if (q.right > b.left && q.left < b.right && q.bottom > b.top && q.top < b.bottom) hits.push({ text: n.textContent.trim().slice(0, 30), dy: [+(q.top - b.top).toFixed(1), +(q.bottom - b.bottom).toFixed(1)] });
      }
    }
    const ceo = root.querySelector('.qd-hd-ceo > span:first-child')?.getBoundingClientRect();
    const inn = box.parentElement.getBoundingClientRect();
    const k = box.offsetWidth / b.width; // 미리보기 축소 배율을 되돌린 값(px, 용지 기준)
    return { box: { w: box.offsetWidth, h: box.offsetHeight, z: getComputedStyle(box).zIndex }, headH: root.offsetHeight, nameGap: ceo ? +((b.left - ceo.right) * k).toFixed(1) : null, coversIn: b.left <= inn.left && b.right >= inn.right, hits };
  });
  const m = page.locator('#preview-panel [data-testid="seal-omit-mark"]').first();
  const mb = await m.boundingBox();
  await page.screenshot({ path: join(OUT, 'seal-layer-zoom.png'), clip: { x: mb.x - 260, y: mb.y - 60, width: 560, height: 140 } });
  await head.screenshot({ path: join(OUT, 'seal-layer-head.png') });
  await ctx.close();
} finally { await browser.close(); }
writeFileSync(join(OUT, 'seal-layer.json'), JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 1));
if (!res?.box || res.box.h !== 42 || res.box.w !== 52 || !res.coversIn || !(res.nameGap > 0)) { console.error('FAIL 직인 생략 레이어(크기 42×52, 「(인)」 덮음, 이름과 떨어짐)'); process.exit(1); }
