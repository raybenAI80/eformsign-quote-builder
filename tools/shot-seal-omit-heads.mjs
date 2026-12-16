// 견적서 종류별(일반·공공·AI·구축형) 머리의 「(인)」+점선 「직인 생략」 표시를 확대 캡처하고 겹침·잘림을 잰다(2026-12-16).
// 일반 견적서 PDF 1쪽 머리도 렌더해 저장한다. 실패 조건이 있으면 exit 1.
// 실행: QB_PORT=<포트> node --env-file=<.env> tools/shot-seal-omit-heads.mjs <출력 폴더>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, fillBasic, fillSales, launchBrowser, dismissOnboarding, downloadTo, acceptConfirmModal, runPython } from './lib/quote-driver.mjs';

const OUT = resolve(process.argv[2] ?? '.work/seal');
mkdirSync(OUT, { recursive: true });
const { chromium } = loadPlaywright();
const tab = async (page, name) => { await page.getByRole('button', { name }).first().click(); await page.waitForTimeout(300); };

// 표시 상자(.qd-hd-omit)와 다른 글자 조각·머리 밖 경계를 잰다
const measure = (page, sel) => page.evaluate(sel => {
  const root = document.querySelector(sel);
  const mark = root?.querySelector('[data-testid="seal-omit-mark"]');
  const box = mark?.querySelector('.qd-hd-omit');
  if (!box) return { mark: false };
  const b = box.getBoundingClientRect();
  const hit = q => q.width > 0 && q.right > b.left + 0.5 && q.left < b.right - 0.5 && q.bottom > b.top + 0.5 && q.top < b.bottom - 0.5;
  const overlap = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    if (!n.textContent.trim() || mark.contains(n)) continue;
    const rg = document.createRange();
    rg.selectNodeContents(n);
    if ([...rg.getClientRects()].some(hit)) overlap.push(n.textContent.trim().slice(0, 30));
  }
  // 상자를 담은 칸(머리 칸 .qd-bd 또는 compact 줄)의 경계 밖으로 나가는지
  const cell = box.closest('.qd-bd, .qd-hd-r, [data-testid="quote-head-compact"]');
  const c = cell.getBoundingClientRect();
  const clipped = b.left < c.left - 0.5 || b.right > c.right + 0.5 || b.top < c.top - 0.5 || b.bottom > c.bottom + 0.5;
  const name = mark.parentElement.firstElementChild?.getBoundingClientRect();
  return {
    mark: true,
    text: mark.textContent.replace(/\s+/g, ''),
    size: [Math.round(b.width), Math.round(b.height)],
    border: getComputedStyle(box).borderTopStyle,
    overlap, clipped,
    nameGap: name ? Math.round(b.left - name.right) : null,
  };
}, sel);

const vite = await startVite(Number(process.env.QB_PORT ?? 3098));
const results = {};
const failures = [];
try {
  const browser = await launchBrowser(chromium);
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 3, acceptDownloads: true });
    await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ } });
    const page = await ctx.newPage();
    await page.goto(`${vite.base}/?bypass-auth`);
    await dismissOnboarding(page);
    await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
    await fillBasic(page);
    await fillSales(page);
    await tab(page, /항목/);
    await page.getByRole('button', { name: '+ 추가 문서' }).click();
    await tab(page, /옵션 설정/);
    const sealSection = page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first();
    await sealSection.locator('button', { hasText: '직인 생략' }).click();
    await page.waitForTimeout(300);

    for (const [file, branding] of [['1-default', 'default'], ['2-public', 'public'], ['3-support', 'ai'], ['4-onprem', 'onprem']]) {
      await tab(page, /옵션 설정/);
      await page.locator(`[data-branding="${branding}"]`).click();
      await acceptConfirmModal(page, '그대로 두고 바꾸기');
      await page.waitForTimeout(600);
      const sel = branding === 'onprem' ? '#preview-panel [data-testid="quote-head-compact"]' : '#preview-panel .qd-three';
      await page.locator(sel).first().screenshot({ path: join(OUT, `${file}.png`) });
      // 공급자 칸(또는 대표이사 줄 주변)만 더 크게
      await page.locator('#preview-panel [data-testid="seal-omit-mark"]').first().evaluate(el => el.scrollIntoView({ block: 'center' }));
      const r = await measure(page, sel);
      results[file] = r;
      if (!(r.mark && r.text === '(인)직인생략' && r.border === 'dashed' && r.overlap.length === 0 && !r.clipped && r.nameGap > 0)) failures.push(`${file}: ${JSON.stringify(r)}`);
      // 숨김도 같은 표시, 직인 표시(이미지 없음)면 없음
      for (const [label, want] of [['숨김', true], ['직인 표시', false]]) {
        await sealSection.locator('button', { hasText: label }).click();
        await page.waitForTimeout(250);
        const has = await page.locator('#preview-panel [data-testid="seal-omit-mark"]').count();
        results[`${file}-${label}`] = has;
        if (Boolean(has) !== want) failures.push(`${file} ${label}: 표시 ${has}개`);
      }
      await sealSection.locator('button', { hasText: '직인 생략' }).click();
      await page.waitForTimeout(250);
    }

    // 일반 견적서 PDF 1쪽 머리
    await tab(page, /옵션 설정/);
    await page.locator('[data-branding="default"]').click();
    await acceptConfirmModal(page, '그대로 두고 바꾸기');
    await page.waitForTimeout(600);
    const pdf = join(OUT, 'default.pdf');
    await downloadTo(page, async () => {
      await page.locator('button[title="PDF / 인쇄"]').click();
      const modal = page.getByTestId('notes-mismatch-modal');
      if (await modal.waitFor({ timeout: 2500 }).then(() => true, () => false)) await modal.getByRole('button', { name: '그대로 저장' }).click();
    }, pdf, 240000);
    // 1쪽을 4배로 렌더하고 위쪽 머리(공급자·고객사·영업 담당자 칸)를 잘라 저장, 글자 층에 「직인」「생략」이 있는지 본다
    const py = [
      'import sys,fitz',
      'd=fitz.open(sys.argv[1]);p=d[0];r=p.rect',
      'hits=p.search_for("직인");print("hits",len(hits))',
      'y=[h.y1 for h in hits] or [r.height*0.3]',
      'clip=fitz.Rect(0,max(0,min(y)-140),r.width,min(r.height,max(y)+30))',
      'p.get_pixmap(matrix=fitz.Matrix(4,4),clip=clip,alpha=False).save(sys.argv[2])',
      'print("text", "생략" in p.get_text())',
    ].join('\n');
    const pr = runPython(['-c', py, pdf, join(OUT, '5-default-pdf.png')]);
    results.pdf = pr.stdout.trim();
    if (pr.status !== 0 || !/hits [1-9]/.test(pr.stdout)) failures.push(`일반 견적서 PDF 에 직인 생략 표시가 없음: ${pr.stdout} ${pr.stderr}`);
    await ctx.close();
  } finally { await browser.close(); }
} finally { vite.stop(); }
writeFileSync(join(OUT, 'results.json'), JSON.stringify({ results, failures }, null, 2));
console.log(JSON.stringify({ results, failures }, null, 1));
if (failures.length) { console.error('FAIL', failures.length); process.exit(1); }
console.log('PASS');
