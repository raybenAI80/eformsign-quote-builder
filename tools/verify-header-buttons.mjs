#!/usr/bin/env node
/**
 * 헤더 버튼 검사 (2026-12-15, 「임시저장」 버튼 삭제와 함께 추가):
 *  - 헤더 오른쪽 버튼이 미리보기 스위치, 초기화, 멀티 견적, PNG, PDF(+▾) 순서인가
 *  - 헤더 어디에도 「임시저장」 글자가 없는가
 *  - 옛 버튼이 남긴 localStorage 키 `eformsign_quote_temp_save` 가 새로고침(앱 시작) 때 지워지는가
 *  - 버튼 줄이 헤더 높이 안에 한 줄로 들어오는가
 * 헤더 화면과 전체 화면을 저장한다.
 *
 * 사용: node tools/verify-header-buttons.mjs --base http://localhost:3001 [--out <폴더>] [--width 1366 --height 768]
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
const out = arg('out', join(tmpdir(), 'header-buttons'));
const width = Number(arg('width', 1366));
const height = Number(arg('height', 768));
mkdirSync(out, { recursive: true });

// 버튼 title 속성 기준 기대 순서 (Header.tsx 와 같은 순서). PDF 분할 버튼은 본 버튼과 ▾ 두 개다.
const EXPECTED_TITLES = [/미리보기/, /초기화/, /멀티 견적/, /PNG/, /PDF/];
const LEGACY_KEY = 'eformsign_quote_temp_save';

const failures = [];
const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
try {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.goto(`${base}/?bypass-auth`);
  await page.evaluate(key => {
    localStorage.setItem('eformsign_quote_onboarding_completed', 'true');
    localStorage.setItem(key, JSON.stringify({ meta: { sealImage: 'data:image/png;base64,' + 'A'.repeat(1000) } }));
  }, LEGACY_KEY);
  await page.reload();
  await page.waitForSelector('[data-tour="header-actions"]');
  await page.waitForTimeout(800);

  const leftover = await page.evaluate(key => localStorage.getItem(key), LEGACY_KEY);
  if (leftover !== null) failures.push(`${LEGACY_KEY} 가 앱 시작 뒤에도 남아 있다`);

  const titles = await page.$$eval('[data-tour="header-actions"] button', bs => bs.map(b => b.getAttribute('title') || b.innerText.trim()));
  console.log('buttons:', JSON.stringify(titles));
  let cursor = 0;
  for (const re of EXPECTED_TITLES) {
    const idx = titles.findIndex((t, i) => i >= cursor && re.test(t));
    if (idx < 0) failures.push(`버튼 ${re} 를 순서대로 찾지 못했다`);
    else cursor = idx + 1;
  }

  const headerText = await page.$eval('header', h => h.innerText + ' ' + [...h.querySelectorAll('[title]')].map(e => e.getAttribute('title')).join(' '));
  if (headerText.includes('임시저장')) failures.push('헤더에 「임시저장」 글자가 남아 있다');

  const geom = await page.evaluate(() => {
    const header = document.querySelector('header').getBoundingClientRect();
    const btns = [...document.querySelectorAll('[data-tour="header-actions"] button')].map(b => b.getBoundingClientRect());
    return { headerTop: header.top, headerBottom: header.bottom, headerRight: header.right, btns: btns.map(r => ({ top: r.top, bottom: r.bottom, right: r.right })) };
  });
  for (const [i, r] of geom.btns.entries()) {
    if (r.top < geom.headerTop || r.bottom > geom.headerBottom) failures.push(`버튼 ${i} 가 헤더 높이를 벗어난다`);
    if (r.right > geom.headerRight + 0.5) failures.push(`버튼 ${i} 가 헤더 오른쪽을 넘는다`);
  }

  await page.screenshot({ path: join(out, `header-${width}x${height}.png`), clip: { x: 0, y: 0, width, height: 120 } });
  await page.screenshot({ path: join(out, `full-${width}x${height}.png`) });
  console.log(`screens -> ${out}`);
} finally {
  await browser.close();
}

if (failures.length) {
  console.log('FAIL\n' + failures.map(f => ` - ${f}`).join('\n'));
  process.exit(1);
}
console.log('PASS');
