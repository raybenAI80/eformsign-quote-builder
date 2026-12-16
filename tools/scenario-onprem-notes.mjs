// 구축형 참고사항 경로별 브라우저 시나리오(2026-12-15 사용자 보고: 품목 없는 구축형 견적 하단에 SaaS 문구 8줄).
// 구축형이 되는(또는 구축형에서 벗어나는) 모든 경로에서 미리보기 하단 참고사항을 읽고,
// 구축형이면 SaaS 전용 문장(문서 사용기한·문서 소진·클라우드 서비스 업데이트·Trial·이용약관 등)이 없는지,
// 구축형이 아니면 구축형 전용 문장(On-premise·{프로젝트명}·유지보수 등)이 없는지 본다.
// 경로: A 종류 버튼(품목 없음) · B 새로고침 복원 · C 멀티 견적 저장→초기화→불러오기 · D 템플릿 저장→초기화→불러오기
//       · E 기록(스냅샷) 저장→초기화→복원 · F 구축형→일반용 · G 손으로 고친 참고사항(바꾸지 않고 경고) · H 사용자 구축형 기본값
//       · I 버그 때 저장된 데이터(구축형+SaaS 문구) 새로고침 · J 같은 데이터의 멀티 견적 불러오기 · K 초기화 뒤에도 구축형 유지 · L 기록 미리보기
// 입력칸 높이: 「구분 표 아래 참고 문구」·비고·참고사항 입력칸에 긴 문구를 넣고 scrollHeight <= clientHeight 인지 본다(1440·1100).
// 실행: PW_CHROME=<chrome-headless-shell.exe> node tools/scenario-onprem-notes.mjs --base http://localhost:3321 --out .work/onprem-notes
//   (verify:export 13단계 onpremnotes 는 `<도구> <출력 폴더>` + 환경변수 QB_BASE_URL 로 부른다)
//   base 는 환경변수(.env)를 넣고 띄운 dev 서버 또는 빌드 미리보기. 견적 값은 모두 가상 값이다. 하나라도 어긋나면 exit 1.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, launchBrowser, dismissOnboarding, fillSales, parseArgs } from './lib/quote-driver.mjs';

const { positional, flags } = parseArgs(process.argv.slice(2), ['base', 'out']);
const BASE = String(flags.base ?? process.env.QB_BASE_URL ?? 'http://localhost:3321').replace(/\/$/, '');
const OUT = resolve(String(flags.out ?? positional[0] ?? '.work/onprem-notes'));
mkdirSync(OUT, { recursive: true });
const DATA_KEY = 'eformsign_quote_simple_contacts_v2_ascii';
const SAVED_KEY = 'eq_saved_quotes';
const ONPREM_CUSTOM_KEY = 'eformsign_custom_reference_notes_onprem';

// planType.ts 의 SaaS 전용·구축형 전용 규칙과 같은 뜻(사용자 보고 8줄을 모두 잡는다)
const SAAS_RE = /문서 사용기한|문서 소진|클라우드 서비스 업데이트|Trial|이용약관|계약기간|전자계약 서비스 eformsign 도입|청구일|이월되지 않/;
const ONPREM_RE = /On-premise|End-User|유지보수|\{프로젝트명\}|프로젝트에만 적용/;
// 미리보기는 {프로젝트명} 을 바꿔 보여 주므로 앞부분만 본다
const ONPREM_FIRST_RE = /^본 견적은 『.*』 프로젝트에만 적용되며/;

const { chromium } = loadPlaywright();
const results = { base: BASE, paths: {}, textarea: {}, failures: [] };
const expect = (key, cond, msg) => { if (!cond) results.failures.push(`${key}: ${msg}`); };

const tab = async (page, name) => {
  await page.getByRole('button', { name }).first().click();
  await page.waitForTimeout(350);
};
const previewNotes = page => page.evaluate(() =>
  [...(document.querySelector('#preview-panel')?.querySelectorAll('.qd-notes p span') ?? [])].map(s => s.textContent.trim()).filter(Boolean));
const sectionNotes = page => page.evaluate(() =>
  [...(document.querySelector('#preview-panel')?.querySelectorAll('[data-testid="onprem-section-note"]') ?? [])].map(e => e.innerText.replace(/\s+/g, ' ').trim()));
// 구축형 머리(촘촘한 머리)가 있으면 구축형 견적서다(headLayout.ts resolveHeadLayout)
const branding = page => page.evaluate(() => {
  const root = document.querySelector('#preview-panel'); // 화면 미리보기 용지(.qd-paper) 자체
  if (!root) return null;
  return Boolean(root.querySelector('[data-testid="quote-head-compact"]'));
});

async function record(page, key, kind, extra = {}) {
  await page.waitForTimeout(400);
  const notes = await previewNotes(page);
  const sec = await sectionNotes(page);
  const onpremTitle = await branding(page);
  const entry = { kind, onpremTitle, notes, sectionNotes: sec, ...extra };
  results.paths[key] = entry;
  const shot = join(OUT, `path-${key}.png`);
  await page.locator('#preview-panel').first().screenshot({ path: shot }).catch(() => {});
  entry.png = shot;
  if (kind === 'onprem') {
    expect(key, onpremTitle === true, '미리보기 제목이 구축형이 아님');
    expect(key, notes.length > 0, '참고사항이 비어 있음');
    const bad = notes.filter(n => SAAS_RE.test(n));
    expect(key, bad.length === 0, `구축형인데 SaaS 문장 ${bad.length}줄: ${bad.join(' / ')}`);
  } else if (kind === 'saas') {
    expect(key, onpremTitle === false, '미리보기 제목이 구축형임');
    const bad = notes.filter(n => ONPREM_RE.test(n));
    expect(key, bad.length === 0, `SaaS 인데 구축형 문장 ${bad.length}줄: ${bad.join(' / ')}`);
  }
  return entry;
}

async function newPage(browser, { width = 1440, seed } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript(s => {
    try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ }
    if (s && !sessionStorage.getItem('__seeded')) {
      sessionStorage.setItem('__seeded', '1');
      for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
      localStorage.setItem('eformsign_quote_onboarding_completed', 'true');
    }
  }, seed ?? null);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(`${BASE}/?bypass-auth`);
  await dismissOnboarding(page);
  await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
  return { ctx, page, errors };
}

const chooseBranding = async (page, id) => {
  await tab(page, /옵션/);
  await page.locator(`[data-branding="${id}"]`).click();
  // 새 종류에 맞지 않는 품목이 있으면 「지우고 바꾸기 / 그대로 두고 바꾸기 / 취소」를 묻는다(brandingSwitch.ts). 품목은 그대로 둔다
  const keep = page.getByRole('button', { name: '그대로 두고 바꾸기', exact: true });
  if (await keep.waitFor({ state: 'visible', timeout: 1500 }).then(() => true, () => false)) await keep.click();
  await page.waitForTimeout(400);
};
const confirmDialog = async page => {
  const ok = page.getByRole('button', { name: '확인', exact: true }).last();
  if (await ok.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false)) {
    await ok.click();
    await page.waitForTimeout(400);
  }
};
const resetQuote = async page => {
  await page.locator('header').getByRole('button', { name: /초기화/ }).first().click();
  await confirmDialog(page);
};

/** 버그 때 저장된 모양: 구축형 + SaaS(충전형) 참고사항 그대로 */
const buggyMeta = () => ({
  quoteNo: '', quoteDate: '2026-12-15', validityDays: 30, validityMonths: 1, vatRate: 0.1, supplier: '(주)포시에스',
  customerName: '(주)가상고객', customerManager: '', customerEmail: '', customerContact: '',
  contactInitials: 'BC', contactName: '', contactTitle: '', contactDirect: '', contactMobile: '', contactEmail: '',
  salesManager: '', salesEmail: '', salesContact: '', issueSequence: '1', showDiscount: true,
  brandingMode: 'onprem', projectName: '가상 구축 사업', sector: 'general', subsidyRate: 0, roundingUnit: 0,
  referenceNotes: [
    '본 견적은 『{고객사명}의 전자계약 서비스 eformsign 도입』에 한하여 적용되는 견적입니다.',
    '계약기간: 계약 시작일로부터 1년입니다.',
    '문서 사용기한: 계약 시작일로부터 최대 2년까지 사용할 수 있습니다.',
    '문서 소진 시, 본 견적에 포함된 사항 외에 별도로 사용된 유료 옵션은 실제 사용량에 따라 일괄 청구됩니다.',
    '클라우드 서비스 업데이트로 추가된 신규 기능은 무상으로 제공합니다. (일부 기능은 유상이며, 반영 전에 공지합니다.)',
    '본 계약은 상호 신뢰를 바탕으로 체결하며, 분쟁이 있을 경우 상관례에 따라 상호 협의하여 해결합니다.',
    'Trial 기간 동안 API 연동 기술지원을 요청하시면 유선 및 원격으로 지원합니다.',
    '기타 사항은 www.eformsign.com 이용약관에 따릅니다.',
  ],
});

const LONG = [
  '- 첫째 줄: 가상 안내 문구입니다. 줄이 길어져도 입력칸 안에서 잘리지 않아야 합니다.',
  '- 둘째 줄: 사용자 수와 관계없이 서버 단위로 공급한다는 가상의 설명을 길게 이어 씁니다.',
  '- 셋째 줄: 독립된 조직을 새로 추가하는 경우의 가상 안내를 덧붙입니다.',
  '- 넷째 줄: 입력칸 높이가 내용 줄 수에 맞춰 늘어나는지 확인합니다.',
  '- 다섯째 줄: 마지막 줄까지 스크롤 없이 보여야 합니다.',
].join('\n');

async function measureTextareas(page, label) {
  const m = await page.evaluate(() => [...document.querySelectorAll('textarea')]
    .filter(t => t.offsetParent !== null)
    .map(t => ({ id: t.getAttribute('data-section-note') ?? t.getAttribute('data-testid') ?? t.getAttribute('placeholder') ?? '', sh: t.scrollHeight, ch: t.clientHeight })));
  results.textarea[label] = m;
  for (const t of m) expect(`textarea:${label}`, t.sh <= t.ch + 1, `${t.id} scrollHeight ${t.sh} > clientHeight ${t.ch}`);
  return m;
}

try {
  const browser = await launchBrowser(chromium);
  try {
    // ---- A·B·C·D·E·F·K: 한 창에서 차례로 -------------------------------------------------
    {
      const { ctx, page, errors } = await newPage(browser);
      await tab(page, /기본 정보/);
      await fillSales(page);
      await record(page, '0-start', 'saas');
      await chooseBranding(page, 'onprem');
      await record(page, 'A-branding-no-items', 'onprem');
      // 구분 참고 문구는 품목이 있을 때만 보인다 → 라이선스 1행 넣고 확인
      await tab(page, /항목/);
      await page.locator('[data-onprem-layout="single"]').first().click();
      await confirmDialog(page);
      const a2 = await record(page, 'A2-branding-with-license', 'onprem');
      expect('A2', a2.sectionNotes.some(s => /영구 라이선스/.test(s)), `라이선스 구분 참고 문구가 없음: ${a2.sectionNotes.join(' / ')}`);
      await page.reload();
      await dismissOnboarding(page);
      await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
      await record(page, 'B-reload', 'onprem');
      // C 멀티 견적
      await page.getByRole('button', { name: /멀티 견적/ }).first().click();
      await page.getByPlaceholder(/견적서 이름/).fill('구축 가상 견적');
      await page.getByRole('button', { name: '저장', exact: true }).click();
      await page.waitForTimeout(400);
      await page.getByRole('button', { name: '닫기' }).click();
      // D 템플릿 저장(초기화해도 템플릿은 남는다)
      await tab(page, /기록/);
      await page.getByPlaceholder(/템플릿 이름/).fill('구축 가상 템플릿');
      await page.getByPlaceholder(/템플릿 이름/).press('Enter');
      await page.waitForTimeout(300);
      // K 초기화 → 견적서 종류(구축형)는 설정이라 그대로 두고, 참고사항은 구축형 기본 문구로(RESET_SETTINGS_META_KEYS·resetNoteSetType)
      await resetQuote(page);
      const k = await record(page, 'K-reset', 'onprem');
      expect('K', ONPREM_FIRST_RE.test(k.notes[0] ?? ''), `초기화 뒤 첫 문구 ${k.notes[0]}`);
      await page.getByRole('button', { name: /멀티 견적/ }).first().click();
      await page.locator('ul > li', { hasText: '구축 가상 견적' }).getByRole('button', { name: '불러오기' }).click();
      await confirmDialog(page);
      await record(page, 'C-saved-quote-load', 'onprem');
      // E 기록: 구축형 상태로 버전 저장 → 일반용으로 바꿈 → 그 버전 불러오기(초기화는 기록을 지우므로 쓰지 않는다)
      await tab(page, /기록/);
      await page.getByPlaceholder(/현재 버전 메모/).first().fill('구축 가상 기록');
      await page.getByPlaceholder(/현재 버전 메모/).first().press('Enter');
      await page.waitForTimeout(300);
      await chooseBranding(page, 'default');
      await record(page, 'E0-before-restore', 'saas');
      await tab(page, /기록/);
      await page.getByRole('button', { name: '불러오기', exact: true }).first().click();
      await confirmDialog(page);
      await record(page, 'E-snapshot-restore', 'onprem');
      await resetQuote(page);
      await tab(page, /기록/);
      await page.getByRole('button', { name: '적용', exact: true }).first().click({ force: true }).catch(e => results.failures.push(`D: 템플릿 적용 버튼 없음 ${e.message.split('\n')[0]}`));
      await confirmDialog(page);
      await record(page, 'D-template-load', 'onprem');
      // F 구축형 → 일반용(품목 있음)
      await chooseBranding(page, 'default');
      await record(page, 'F-onprem-to-default', 'saas');
      // F2 다시 구축형
      await chooseBranding(page, 'onprem');
      await record(page, 'F2-default-to-onprem', 'onprem');
      expect('A..F', errors.length === 0, `콘솔 오류 ${errors.slice(0, 3).join(' | ')}`);
      await ctx.close();
    }

    // ---- G: 손으로 고친 참고사항은 바꾸지 않고 경고한다 -------------------------------------
    {
      const { ctx, page } = await newPage(browser);
      await tab(page, /기본 정보/);
      const first = page.locator('textarea[placeholder="참조 사항 입력..."]').first();
      await first.fill(`${await first.inputValue()} (가상 수정)`);
      await chooseBranding(page, 'onprem');
      const g = await record(page, 'G-edited-notes', 'any');
      expect('G', g.notes.some(n => /가상 수정/.test(n)), '손으로 고친 참고사항이 바뀌었음');
      await tab(page, /기본 정보/);
      const warn = await page.getByTestId('notes-mismatch-warning').count();
      g.warning = warn;
      expect('G', warn === 1, '품목 없는 구축형에서 SaaS 문구 경고가 보이지 않음');
      await page.getByTestId('notes-mismatch-warning').screenshot({ path: join(OUT, 'path-G-warning.png') }).catch(() => {});
      await ctx.close();
    }

    // ---- H: 사용자가 저장한 구축형 기본값 ------------------------------------------------
    {
      const custom = ['가상 사용자 구축형 문구 하나입니다.', '본 견적에 적히지 않은 사항은 별도 협의에 따라 진행합니다.'];
      const { ctx, page } = await newPage(browser, { seed: { [ONPREM_CUSTOM_KEY]: JSON.stringify(custom) } });
      await chooseBranding(page, 'onprem');
      const h = await record(page, 'H-custom-onprem-set', 'onprem');
      expect('H', h.notes[0] === custom[0] && h.notes.length === 2, `사용자 구축형 기본값이 아님: ${h.notes.join(' / ')}`);
      await ctx.close();
    }

    // ---- I·J·L: 버그 때 저장된 데이터 ----------------------------------------------------
    {
      const meta = buggyMeta();
      const saved = [{ id: 'bug1', name: '버그 때 저장한 구축형', savedAt: new Date().toISOString(), meta, items: [] }];
      const stored = { meta, items: [], presets: [], history: [{ id: 'h1', label: '버그 기록', createdAt: new Date().toISOString(), meta, items: [], summary: { msrpSum: 0, offerSum: 0, grand: 0 } }] };
      const { ctx, page } = await newPage(browser, { seed: { [DATA_KEY]: JSON.stringify(stored), [SAVED_KEY]: JSON.stringify(saved) } });
      await record(page, 'I-legacy-reload', 'onprem');
      await chooseBranding(page, 'default');
      await page.getByRole('button', { name: /멀티 견적/ }).first().click();
      await page.locator('ul > li', { hasText: '버그 때 저장한 구축형' }).getByRole('button', { name: '불러오기' }).click();
      await confirmDialog(page);
      await record(page, 'J-legacy-saved-load', 'onprem');
      // L 기록 미리보기(복원 전 미리보기 화면)
      await chooseBranding(page, 'default');
      await tab(page, /기록/);
      const eye = page.locator('button[title="미리보기"]').first();
      if (await eye.count()) {
        await eye.click();
        await record(page, 'L-legacy-snapshot-preview', 'onprem');
        await page.locator('button[title="미리보기 종료"]').first().click().catch(() => {});
      }
      await ctx.close();
    }

    // ---- 입력칸 높이 --------------------------------------------------------------------
    for (const width of [1440, 1100]) {
      const { ctx, page } = await newPage(browser, { width });
      await chooseBranding(page, 'onprem');
      await tab(page, /항목/);
      await page.locator('[data-onprem-layout="single"]').first().click();
      await confirmDialog(page);
      for (const key of ['onpremThirdParty', 'onpremIntegration', 'onpremTenant']) {
        await page.locator(`[data-quick-add="${key}"]`).click();
        await page.waitForTimeout(200);
      }
      await page.waitForTimeout(300);
      await measureTextareas(page, `${width}-items-default`);
      await page.locator('[data-testid="onprem-section-notes"]').screenshot({ path: join(OUT, `textarea-section-notes-${width}.png`) });
      await page.locator('textarea[data-section-note="ThirdParty"]').fill(LONG);
      await page.getByTestId('onprem-remark').first().fill(LONG);
      await page.waitForTimeout(300);
      await measureTextareas(page, `${width}-items-long`);
      await tab(page, /기본 정보/);
      const first = page.locator('textarea[placeholder="참조 사항 입력..."]').first();
      await first.fill(LONG);
      await page.waitForTimeout(300);
      await measureTextareas(page, `${width}-basic-long`);
      await first.screenshot({ path: join(OUT, `textarea-reference-note-${width}.png`) });
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
} catch (e) {
  results.failures.push(`예외: ${e.stack ?? e}`);
}

writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
for (const [k, v] of Object.entries(results.paths)) console.log(`${k} [${v.kind}] onpremTitle=${v.onpremTitle} notes=${v.notes.length} first="${(v.notes[0] ?? '').slice(0, 40)}"`);
for (const [k, v] of Object.entries(results.textarea)) console.log(`textarea ${k}: ${v.map(t => `${t.sh}/${t.ch}`).join(' ')}`);
console.log(results.failures.length ? `FAIL ${results.failures.length}\n- ${results.failures.join('\n- ')}` : 'PASS');
process.exit(results.failures.length ? 1 : 0);
