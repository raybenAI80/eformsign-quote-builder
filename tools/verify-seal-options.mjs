// 옵션 탭 「직인 표시」 카드 순서(숨김·직인 생략·직인 표시)와 기본 선택(숨김), 선택 동작, 미리보기·PDF 직인 표시를 검증한다.
// 직인은 업로드한 이미지로만 보인다(2026-12-15): 「직인 표시」인데 이미지가 없으면 견적서에는 아무것도 없고 편집기에 업로드 안내가 보인다.
// 시험용 직인은 테스트 전용 가상 이미지(작은 PNG)를 업로드 칸으로 넣는다.
// 실행: PW_CHROME=<chrome-headless-shell.exe> PYI=<python> node --env-file=<.env> --env-file=<.env.local> tools/verify-seal-options.mjs <출력 폴더>
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlaywright, startVite, downloadTo, fillBasic, fillSales, launchBrowser, runPython, dismissOnboarding, acceptConfirmModal } from './lib/quote-driver.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.argv[2] ?? '.work/verify-seal-options');
mkdirSync(OUT, { recursive: true });

const { chromium } = loadPlaywright();
const vite = await startVite(Number(process.env.QB_PORT ?? 3016));
try {
  const browser = await launchBrowser(chromium);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
    await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ } });
    const page = await ctx.newPage();
    await page.goto(`${vite.base}/?bypass-auth`);
    await dismissOnboarding(page);
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    await fillBasic(page);
    await fillSales(page);
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: '+ 추가 문서' }).click();
    await page.getByRole('button', { name: /옵션 설정/ }).first().click();
    await page.waitForTimeout(400);

    const cards = () => page.evaluate(() => {
      const h = [...document.querySelectorAll('span')].find(s => s.textContent.trim() === '직인 표시');
      const wrap = h.closest('div.mt-5').querySelector('div.flex.gap-2');
      return [...wrap.querySelectorAll('button')].map(b => ({ label: b.innerText.trim(), selected: b.getAttribute('aria-pressed') === 'true' }));
    });
    const sealInPreview = () => page.evaluate(() => ({
      stamp: document.querySelectorAll('aside .qd-seal-img').length,
      fakeStamp: document.querySelectorAll('aside .qd-seal').length, // 예전 가짜 도장 그림. 0 이어야 한다
      omitText: document.querySelectorAll('aside .qd-ceo-omit').length, // 예전 글자 「(직인 생략)」. 2026-12-16 부터 0 이어야 한다
      // 점선 네모 「직인 생략」(「(인)」 없음, 2026-12-17)(구축형과 같은 표시, 2026-12-16 일반 견적서에도 적용)
      mark: document.querySelectorAll('aside [data-testid="seal-omit-mark"]').length,
      guide: document.querySelectorAll('[data-testid="seal-omit-guide"]').length,
      uploadHint: document.querySelectorAll('[data-testid="seal-upload-hint"]').length,
    }));
    // 테스트 전용 가상 직인: 16×16 빨간 PNG(실제 직인 아님)
    const TEST_SEAL_PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAF0lEQVR4nGO4YiNDEmIY1TCqYVTDcNYAADYL0+zvu+efAAAAAElFTkSuQmCC', 'base64');
    const out = {};
    out.initial = { cards: await cards(), preview: await sealInPreview() };
    const section = page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first();
    await section.scrollIntoViewIfNeeded();
    await section.screenshot({ path: join(OUT, 'seal-cards-initial.png') });

    for (const label of ['직인 생략', '직인 표시', '숨김']) {
      await section.locator('button', { hasText: label }).click();
      await page.waitForTimeout(300);
      out['select-' + label] = { cards: (await cards()).filter(c => c.selected).map(c => c.label), preview: await sealInPreview() };
      if (label === '직인 표시') {
        await section.screenshot({ path: join(OUT, 'seal-cards-stamped.png') });
        // 업로드 칸으로 시험용 이미지를 넣으면 그때 직인이 보인다
        await section.locator('input[type="file"]').setInputFiles({ name: 'test-seal.png', mimeType: 'image/png', buffer: TEST_SEAL_PNG });
        await page.waitForTimeout(500);
        out.uploaded = { preview: await sealInPreview() };
        await section.screenshot({ path: join(OUT, 'seal-cards-uploaded.png') });
      }
    }
    // 초기화(새 견적서) 후 직인 설정 유지: 직인 표시를 고른 뒤 초기화
    await section.locator('button', { hasText: '직인 표시' }).click();
    await page.getByRole('button', { name: /초기화/ }).first().click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /^초기화$|계속|확인/ }).last().click().catch(() => {});
    await page.waitForTimeout(600);
    await page.getByRole('button', { name: /옵션 설정/ }).first().click();
    await page.waitForTimeout(400);
    out.afterReset = { cards: await cards(), preview: await sealInPreview() };
    // 초기화는 직인 설정(표시 방식·이미지)을 유지한다(2026-12-15 편집기 점검 1번). 아래 기본 상태 검사를 위해 손으로 이미지 삭제·숨김으로 돌린다
    const delBtn = section.locator('button', { hasText: /^삭제$/ });
    if (await delBtn.count()) { await delBtn.first().click(); await page.waitForTimeout(300); }
    await section.locator('button', { hasText: '숨김' }).click();
    await page.waitForTimeout(300);

    // 기본 상태(숨김) PDF: 점선 「직인 생략」 표시가 글자 층에도 있다(2026-12-16 부터. 그 전에는 없어야 했다)
    await page.getByRole('button', { name: /항목/ }).first().click();
    await page.getByRole('button', { name: '+ 추가 문서' }).click();
    await fillBasic(page); await fillSales(page);
    const pdf = join(OUT, 'seal-default.pdf');
    await downloadTo(page, () => page.locator('button[title="PDF / 인쇄"]').click(), pdf, 240000);
    const r = runPython([join(HERE, 'inspect-pdf.py'), pdf, '--find', '직인', '포시에스\n인', '대표이사']);
    out.pdf = r.stdout.split(/\r?\n/).filter(l => /pages=|search|chars/.test(l));
    // 구축형(compact 머리): 숨김·직인 생략이면 점선 네모 「직인 생략」, 직인 표시(이미지 없음)면 없음. 편집기에 짧은 안내
    await page.getByRole('button', { name: /옵션 설정/ }).first().click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /구축형/ }).first().click();
    await acceptConfirmModal(page, '그대로 두고 바꾸기');
    await page.waitForTimeout(500);
    const onpremMark = () => page.evaluate(() => {
      const m = document.querySelector('aside [data-testid="seal-omit-mark"]');
      const b = m?.querySelector('.qd-hd-omit');
      return {
        mark: Boolean(m), text: m ? m.textContent.replace(/\s+/g, '') : null, border: b ? getComputedStyle(b).borderTopStyle : null, size: b ? [b.offsetWidth, b.offsetHeight] : null, z: b ? getComputedStyle(b).zIndex : null,
        guide: document.querySelectorAll('[data-testid="seal-omit-guide"]').length,
        fake: document.querySelectorAll('aside .qd-seal').length,
      };
    });
    const section2 = page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first();
    out.onprem = {};
    for (const [key, label] of [['hidden', '숨김'], ['omitted', '직인 생략'], ['stamped', '직인 표시']]) {
      await section2.locator('button', { hasText: label }).click();
      await page.waitForTimeout(300);
      out.onprem[key] = await onpremMark();
      if (key === 'omitted') await page.locator('aside [data-testid="quote-head-compact"]').first().screenshot({ path: join(OUT, 'seal-onprem-omitted.png') });
    }
    console.log(JSON.stringify(out, null, 1));
    writeFileSync(join(OUT, 'results.json'), JSON.stringify(out, null, 2));
    await ctx.close();
  } finally { await browser.close(); }
} finally { vite.stop(); }
