// 참고 그림 1장: classic(3칸) 머리 대표이사 칸에 「(인)」+점선 「직인 생략」 표시를 넣으면 어떻게 보이는지(개발용, 앱 코드는 바꾸지 않는다).
// 실행: PLAYWRIGHT_CORE=<playwright-core> QB_PORT=<포트> node --env-file=<.env> --env-file=<.env.local> tools/shot-classic-seal-omit.mjs <출력 폴더>
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, fillBasic, fillSales, launchBrowser, dismissOnboarding } from './lib/quote-driver.mjs';

const OUT = resolve(process.argv[2] ?? '.work/seal-omit');
mkdirSync(OUT, { recursive: true });
const { chromium } = loadPlaywright();
const vite = await startVite(Number(process.env.QB_PORT ?? 3143));
try {
  const browser = await launchBrowser(chromium);
  try {
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
    await page.goto(`${vite.base}/?bypass-auth&qdHeader=classic`);
    await dismissOnboarding(page);
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    await fillBasic(page);
    await fillSales(page);
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.getByRole('button', { name: '+ 추가 문서' }).click();
    await page.waitForTimeout(500);
    const ok = await page.evaluate(() => {
      const ceo = document.querySelector('#preview-panel .qd-ceo');
      if (!ceo) return false;
      const m = document.createElement('span');
      m.className = 'qd-hd-in';
      m.innerHTML = '(인)<span class="qd-hd-omit"><span>직인</span><span>생략</span></span>';
      ceo.appendChild(m);
      return true;
    });
    if (!ok) throw new Error('classic 머리의 .qd-ceo 를 찾지 못함');
    await page.locator('#preview-panel .qd-three').first().screenshot({ path: join(OUT, 'classic-seal-omit.png') });
  } finally { await browser.close(); }
} finally { vite.stop(); }
