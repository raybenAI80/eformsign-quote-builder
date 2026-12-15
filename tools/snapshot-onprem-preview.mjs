// 구축형 견적서 미리보기 용지를 독립 HTML 한 장으로 떠낸다(한국어 줄바꿈 검사 korean-linebreak CLI 의 --file 입력용).
// 구축형 → 「이중화+재해복구」 → 3rd Party 1행 → 인건비 1행 → 구축형 참고사항 + 가견적 문구를 넣은 상태의 #pdf-preview-panel .qd-paper 와
// 문서의 모든 CSS 를 한 파일에 담는다. 견적 값은 모두 가상 값이다.
// 실행: [PW_CHROME=<chrome-headless-shell.exe>] node tools/snapshot-onprem-preview.mjs --base http://localhost:3061 --out <파일.html>
//   base 는 환경변수(.env)를 넣고 띄운 dev 서버여야 한다.
// 검사: node C:/Users/FORCS/.agent-harness/tools/korean-linebreak/cli.mjs --file <파일.html> --widths 1440,1100
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadPlaywright, launchBrowser, dismissOnboarding, fillBasic, fillSales, parseArgs, acceptConfirmModal } from './lib/quote-driver.mjs';

const { flags } = parseArgs(process.argv.slice(2), ['base', 'out']);
const BASE = String(flags.base ?? 'http://localhost:3061').replace(/\/$/, '');
const OUT = resolve(String(flags.out ?? '.work/onprem-preview-snapshot.html'));

const { chromium } = loadPlaywright();
const browser = await launchBrowser(chromium);
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 1000 } })).newPage();
  await page.goto(`${BASE}/?bypass-auth`);
  await dismissOnboarding(page);
  await fillBasic(page, '(주)가상정보');
  await fillSales(page);
  const tab = name => page.getByRole('button', { name }).first().click();
  await tab(/옵션/);
  await page.locator('[data-branding="onprem"]').click();
  await acceptConfirmModal(page, '그대로 두고 바꾸기');
  await tab(/기본 정보/);
  await page.locator('#onprem-project-name').fill('가상 전자계약 플랫폼 구축');
  await tab(/항목/);
  await page.locator('[data-onprem-layout="redundantDr"]').click();
  for (const key of ['onpremThirdParty', 'onpremIntegration']) {
    await page.locator(`[data-quick-add="${key}"]`).click();
    await page.waitForTimeout(300);
  }
  await tab(/기본 정보/);
  await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
  await acceptConfirmModal(page, '바꾸기');
  await page.locator('[data-optional-note="estimate"]').click();
  await page.waitForTimeout(600);
  const html = await page.evaluate(() => {
    const css = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch { return ''; } }).join('\n');
    const paper = document.querySelector('#pdf-preview-panel .qd-paper');
    if (!paper) throw new Error('#pdf-preview-panel .qd-paper 없음');
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><title>구축형 미리보기</title><style>${css}</style></head><body><main>${paper.outerHTML}</main></body></html>`;
  });
  writeFileSync(OUT, html);
  console.log(`saved ${OUT} (${html.length} chars)`);
} finally {
  await browser.close();
}
