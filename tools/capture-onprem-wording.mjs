// 구축형 유지보수 문구·테넌트 구분 참고 캡처(2026-12-15 문구 교체 확인용).
// 구축형 견적(라이선스 이중화 + 테넌트 1행)을 만들고 요율 15%·20% 각각 PNG 저장 → 저장 PNG 와 참고사항·테넌트 참고 확대 사진을 남긴다.
// 화면 미리보기의 유지보수 줄·테넌트 참고 글자를 기대 문장과 대조하고, 하나라도 어긋나면 exit 1.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node --env-file=<.env> --env-file=<.env.local> tools/capture-onprem-wording.mjs <출력 폴더>
//   (QB_BASE_URL 이 있으면 vite 를 새로 띄우지 않는다.) 견적 값은 모두 가상 값이다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, fillBasic, fillSales, downloadTo, launchBrowser, dismissOnboarding, parseArgs } from './lib/quote-driver.mjs';

const { positional } = parseArgs(process.argv.slice(2));
const OUT = resolve(positional[0] ?? '.work/onprem-notes/wording');
mkdirSync(OUT, { recursive: true });

const EXPECT = {
  15: '유상 유지보수 요율: 라이선스 품목 공급가의 연 15% 적용 (업그레이드 및 정기 점검, 기능 추가 희망 시 별도 협의)',
  20: '유상 유지보수 요율: 업데이트·기능 추가 희망 시 라이선스 품목 공급가의 연 20% 적용',
};
const TENANT_NOTE = '테넌트 사용료는 초기 도입 비용 및 서버 라이선스 유지보수 비용과 별도입니다.';
const failures = [];
const expect = (step, ok, msg) => { if (!ok) failures.push(`[${step}] ${msg}`); };

const { chromium } = loadPlaywright();
const vite = await startVite(Number(process.env.QB_PORT ?? 3027));
const results = {};
try {
  const browser = await launchBrowser(chromium);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
    await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 이미 없음 */ } });
    const page = await ctx.newPage();
    page.on('dialog', d => d.accept());
    await page.goto(`${vite.base}/?bypass-auth`);
    await dismissOnboarding(page);
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    await fillBasic(page, '(주)가상정보');
    await fillSales(page);

    await page.getByRole('button', { name: /옵션/ }).first().click();
    await page.waitForTimeout(400);
    await page.locator('[data-branding="onprem"]').click();
    await page.waitForTimeout(400);

    await page.getByRole('button', { name: /기본 정보/ }).first().click();
    await page.waitForTimeout(400);
    await page.locator('#onprem-project-name').fill('가상 전자계약 구축');

    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.waitForTimeout(400);
    await page.locator('[data-onprem-layout="redundant"]').click();
    await page.waitForTimeout(400);
    await page.locator('[data-quick-add="onpremTenant"]').click();
    await page.waitForTimeout(400);

    for (const rate of [15, 20]) {
      await page.getByRole('button', { name: /옵션/ }).first().click();
      await page.waitForTimeout(300);
      const label = rate === 20 ? '20% (업데이트 포함)' : `${rate}%`;
      await page.getByTestId('onprem-maintenance').getByRole('button', { name: label, exact: true }).click();
      await page.waitForTimeout(400);
      const seen = await page.evaluate(() => {
        const paper = document.querySelector('#preview-panel');
        return {
          notes: [...(paper?.querySelectorAll('.qd-notes p span') ?? [])].map(s => s.textContent.trim()),
          sectionNotes: [...(paper?.querySelectorAll('[data-testid="onprem-section-note"]') ?? [])].map(tr => tr.innerText.trim()),
        };
      });
      results[rate] = seen;
      const maint = seen.notes.find(n => n.startsWith('유상 유지보수 요율')) ?? null;
      expect(`rate${rate}`, maint === EXPECT[rate], `유지보수 줄: ${maint}`);
      expect(`rate${rate}`, seen.sectionNotes.join('\n').includes(TENANT_NOTE), '테넌트 구분 참고에 별도 비용 안내 없음');
      await page.locator('#preview-panel .qd-notes').first().screenshot({ path: join(OUT, `notes-${rate}.png`) });
      const tenantNote = page.locator('#preview-panel [data-testid="onprem-section-note"]', { hasText: TENANT_NOTE }).first();
      if (await tenantNote.count()) await tenantNote.screenshot({ path: join(OUT, `tenant-note-${rate}.png`) });
      const png = await downloadTo(page, () => page.locator('button[title="PNG 이미지로 저장"]').click(), join(OUT, `onprem-${rate}.png`), 240000);
      results[`png${rate}`] = png.name;
    }
  } finally {
    await browser.close();
  }
} finally {
  vite.stop();
}
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ results, failures }, null, 2));
console.log(JSON.stringify({ results, failures }, null, 2));
process.exit(failures.length ? 1 : 0);
