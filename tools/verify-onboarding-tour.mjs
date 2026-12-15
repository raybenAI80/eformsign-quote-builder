#!/usr/bin/env node
/**
 * 사용가이드(온보딩 투어) 검사: 「사용가이드」 버튼으로 투어를 다시 시작해 모든 단계를 넘기며
 *  - 단계 제목이 기대한 순서대로 나오는가 (대상을 못 찾아 건너뛴 단계가 없는가)
 *  - 대상이 있는 단계는 그 대상이 화면에 있는가
 *  - 말풍선이 화면(기본 1366x768) 안에 다 들어오고 내용이 넘치지 않는가
 *  - 「기본 정보」·「항목」 단계에서 탭이 맞게 바뀌는가, 「이전」으로 되돌리면 「기본 정보」로 돌아가는가
 * 를 확인하고 단계별 화면을 저장한다.
 *
 * 사용: node tools/verify-onboarding-tour.mjs --base http://localhost:3001 [--out <폴더>] [--width 1366 --height 768]
 * 개발 서버(npm run dev)가 떠 있어야 한다. exit 0 = 통과, 1 = 실패.
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadPlaywright, launchBrowser } from './lib/quote-driver.mjs';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : def;
};
const base = arg('base', 'http://localhost:3001');
const out = arg('out', join(tmpdir(), 'onboarding-tour'));
const width = Number(arg('width', 1366));
const height = Number(arg('height', 768));

// 투어 단계 제목과 대상, 그 단계에서 보여야 하는 탭 제목 (OnboardingTour.tsx 와 같은 순서)
const EXPECTED = [
  { title: '견적서 빌더 사용가이드', target: null },
  // 견적서 종류 4가지(구축형 포함)를 안내하는지 본다
  { title: '작업 단계', target: '[data-tour="step-bar"]', bodyIncludes: '견적서 종류(일반·공공·AI·구축형)' },
  { title: '기본 정보', target: '[data-tour="workspace"]', tabHeading: '견적 정보' },
  { title: '항목', target: '[data-tour="step-bar"]', tabHeading: '항목 관리' },
  { title: '실시간 미리보기', target: '[data-tour="preview-panel"]' },
  { title: '저장과 내보내기', target: '[data-tour="header-actions"]' },
  { title: '멀티 견적', target: '[data-tour="multi-quote"]' },
  { title: '안내를 마쳤습니다', target: null },
];

mkdirSync(out, { recursive: true });
const failures = [];
const fail = msg => { failures.push(msg); console.log(`FAIL ${msg}`); };

const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
try {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  await page.goto(`${base}/?bypass-auth`);
  // 첫 방문이면 투어가 저절로 뜬다. 건너뛰고 버튼으로 다시 시작해 사용자 경로를 그대로 탄다.
  const skip = page.getByText('건너뛰기').first();
  await skip.waitFor({ state: 'visible', timeout: 15000 }).then(() => skip.click()).catch(() => {});
  await page.evaluate(() => localStorage.removeItem('eformsign_quote_onboarding_completed'));
  await page.getByRole('button', { name: '사용가이드' }).click();

  const tooltip = page.locator('.react-joyride__tooltip');
  const tabHeadingOf = async () =>
    page.evaluate(() => {
      const ws = document.querySelector('[data-tour="workspace"]');
      const h = ws?.querySelector('h2');
      return h?.textContent?.trim() ?? '';
    });

  const checkStep = async (i, label) => {
    const exp = EXPECTED[i];
    await tooltip.waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(700); // 위치 계산·탭 전환이 끝나기를 기다린다
    const info = await tooltip.evaluate(el => {
      const r = el.getBoundingClientRect();
      const head = el.querySelector('h2, h3');
      const overflow = [...el.querySelectorAll('*')].some(n => n.scrollHeight > n.clientHeight + 1 && getComputedStyle(n).overflowY !== 'visible')
        || [...el.querySelectorAll('*')].some(n => n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).overflowX !== 'visible');
      return { title: head?.textContent?.trim() ?? '', body: el.textContent ?? '', top: r.top, bottom: r.bottom, left: r.left, right: r.right, overflow };
    });
    const tag = `${label} step ${i + 1}`;
    if (info.title !== exp.title) fail(`${tag}: 제목 "${info.title}" ≠ 기대 "${exp.title}" (건너뛴 단계가 있을 수 있다)`);
    if (info.top < 0 || info.left < 0 || info.bottom > height || info.right > width)
      fail(`${tag}: 말풍선이 화면 밖으로 나갔다 ${JSON.stringify(info)}`);
    if (info.overflow) fail(`${tag}: 말풍선 안 내용이 넘친다`);
    if (exp.bodyIncludes && !info.body.includes(exp.bodyIncludes)) fail(`${tag}: 본문에 "${exp.bodyIncludes}" 가 없다`);
    if (exp.target) {
      const box = await page.locator(exp.target).first().boundingBox();
      if (!box || box.width === 0 || box.height === 0) fail(`${tag}: 대상 ${exp.target} 이 화면에 없다`);
    }
    if (exp.tabHeading) {
      const h = await tabHeadingOf();
      if (h !== exp.tabHeading) fail(`${tag}: 탭 제목 "${h}" ≠ 기대 "${exp.tabHeading}"`);
    }
    const file = join(out, `${label}-step${i + 1}.png`);
    await page.screenshot({ path: file });
    console.log(`ok? ${tag} "${info.title}" tooltip y=${Math.round(info.top)}..${Math.round(info.bottom)} -> ${file}`);
  };

  const next = () => tooltip.locator('button[data-action="primary"]').click();
  const back = () => tooltip.locator('button[data-action="back"]').click();

  // 앞으로 끝까지
  for (let i = 0; i < EXPECTED.length; i++) {
    await checkStep(i, 'fwd');
    if (i === 3) {
      // 「항목」에서 「이전」을 누르면 「기본 정보」 단계·탭으로 돌아가야 한다
      await back();
      await checkStep(2, 'back');
      await next();
      await checkStep(3, 'again');
    }
    if (i < EXPECTED.length - 1) await next();
  }
  await next(); // 완료
  await page.waitForTimeout(500);
  if (await tooltip.isVisible()) fail('완료를 눌렀는데 투어가 닫히지 않았다');
  const done = await page.evaluate(() => localStorage.getItem('eformsign_quote_onboarding_completed'));
  if (done !== 'true') fail(`완료 표시 값이 "${done}" 이다`);
  await ctx.close();
} finally {
  await browser.close();
}

console.log(failures.length ? `\nFAILED ${failures.length}` : `\nPASS — screenshots in ${out}`);
process.exit(failures.length ? 1 : 0);
