// AutoGrowTextarea 가 대체 글꼴로 높이를 잰 뒤 Pretendard 가 늦게 들어와도 글이 잘리지 않는지 잰다(2026-12-15 의심 확인용).
// Pretendard 요청을 DELAY_MS 만큼 늦추고, 글꼴이 오기 전에 구축형 견적의 긴 참고사항·구분 참고를 넣는다.
// 그 뒤 document.fonts.ready 를 기다려 보이는 textarea 마다 scrollHeight·다시 잰 내용 높이와 clientHeight 를 비교한다. 차이가 있으면 exit 1.
// 2026-12-15 수정 전 측정(1440 폭): 높이 219px, 글꼴 적용 뒤 내용 179px(두 줄 남음). 잘림은 없었다.
// 실행: QB_PORT=<빈 포트> node --env-file=<.env> --env-file=<.env.local> tools/measure-autogrow-font-late.mjs [<출력 폴더>]
//   견적 값은 모두 가상 값이다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, launchBrowser, dismissOnboarding, parseArgs } from './lib/quote-driver.mjs';

const { positional } = parseArgs(process.argv.slice(2));
const OUT = resolve(positional[0] ?? '.work/autogrow-font-late');
mkdirSync(OUT, { recursive: true });
const DELAY_MS = Number(process.env.FONT_DELAY_MS ?? 12000);
const LONG =
  '가상 문구입니다. 본 견적의 라이선스는 서버 단위로 부여되며 이중화 구성 시 대기 서버에도 같은 조건이 적용됩니다. ' +
  '설치·구성·교육 등 기술 지원과 UI 공통 테마 변경이 포함되고, 별도 요청 기능은 협의하여 진행합니다. ' +
  '제3자 구성 요소(데이터베이스·WAS 등)는 고객사가 준비하며 호환 버전은 사전 협의에 따릅니다.';

const measure = page =>
  page.evaluate(() =>
    [...document.querySelectorAll('textarea')]
      .filter(t => t.offsetParent !== null)
      .map(t => {
        const row = { len: t.value.length, scrollHeight: t.scrollHeight, clientHeight: t.clientHeight, width: t.clientWidth };
        // 지금 글꼴로 다시 쟀을 때의 내용 높이(남는 빈 줄이 있는지 보려고). 잰 뒤 원래 높이로 되돌린다.
        const kept = t.style.height;
        t.style.height = 'auto';
        row.naturalScrollHeight = t.scrollHeight;
        t.style.height = kept;
        return row;
      })
  );

const { chromium } = loadPlaywright();
const vite = await startVite(Number(process.env.QB_PORT ?? 3062));
const report = { delayMs: DELAY_MS };
let failed = false;
try {
  const browser = await launchBrowser(chromium);
  try {
    const ctx = await browser.newContext({ viewport: { width: Number(process.env.VIEW_W ?? 1440), height: 1000 }, deviceScaleFactor: 1 });
    await ctx.route('**/PretendardVariable.woff2', async route => {
      await new Promise(r => setTimeout(r, DELAY_MS));
      await route.continue();
    });
    const page = await ctx.newPage();
    page.on('dialog', d => d.accept());
    const t0 = Date.now();
    await page.goto(`${vite.base}/?bypass-auth`);
    await dismissOnboarding(page);
    await page.getByRole('button', { name: /옵션/ }).first().click();
    await page.locator('[data-branding="onprem"]').click();
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.locator('[data-onprem-layout="redundant"]').click();
    for (const t of await page.locator('textarea').all()) if (await t.isVisible()) await t.fill(LONG);
    await page.getByRole('button', { name: /기본 정보/ }).first().click();
    const notes = page.locator('textarea');
    for (const t of await notes.all()) if (await t.isVisible()) await t.fill(`${LONG} ${LONG}`);
    report.fontStatusBefore = await page.evaluate(() => [...document.fonts].filter(f => f.family.includes('Pretendard')).map(f => f.status));
    report.elapsedBeforeMs = Date.now() - t0;
    report.before = await measure(page);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(800);
    report.fontStatusAfter = await page.evaluate(() => [...document.fonts].filter(f => f.family.includes('Pretendard')).map(f => f.status));
    report.basicInfoAfter = await measure(page);
    await page.screenshot({ path: join(OUT, 'basic-info-after-font.png'), fullPage: true });
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.waitForTimeout(500);
    report.itemsAfter = await measure(page);
  } finally {
    await browser.close();
  }
} finally {
  vite.stop();
}
// 잘림(scrollHeight > clientHeight)과 남는 빈 줄(지금 글꼴로 다시 잰 내용 높이와 2px 넘게 다름) 둘 다 실패로 본다.
for (const k of ['basicInfoAfter', 'itemsAfter'])
  for (const m of report[k] ?? []) if (m.scrollHeight > m.clientHeight || Math.abs(m.naturalScrollHeight - m.clientHeight) > 2) failed = true;
report.loadedBeforeFill = !(report.fontStatusBefore ?? []).includes('loading');
writeFileSync(join(OUT, 'result.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.loadedBeforeFill) console.warn('주의: 입력 전에 글꼴이 이미 들어왔다 — 늦은 글꼴 조건이 만들어지지 않았다');
process.exit(failed ? 1 : 0);
