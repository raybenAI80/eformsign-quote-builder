// 견적서 머리 높이와 「A4 한 장에 맞춰 저장」(fit) 글자 크기 측정 + 머리 비교 시안 캡처.
// 기준 시나리오(구축형): 라이선스 2행(설명 5줄씩) + 라이선스 참고 3줄 + 강조 1줄, 인건비 3행(등급·M/M·단가·비고) + 참고 1줄,
//   테넌트 1행, 구축형 참고사항 기본 세트(유지보수 문구 포함). 같은 데이터를 일반(SaaS) 견적서로 바꿔 한 번 더 잰다.
// 머리 모양마다(개발 서버 비교 쿼리 ?qdHeader=classic|compact) 페이지를 새로 열어 같은 시나리오를 입력하고,
//   각 견적서 종류에서 ① 미리보기 1440폭 캡처 ② 머리 높이(px) ③ 용지 높이·한 장 축소 배율·본문 글자 pt(DOM 계산)
//   ④ fit PDF 저장 → 쪽 그림 + PDF 글자 레이어의 실제 글자 크기(pt) 를 남긴다.
// 실행: PW_CHROME=<chrome-headless-shell.exe> node --env-file=<.env> --env-file=<.env.local> tools/measure-head-fit.mjs <출력 폴더> [--heads classic,compact]
// 결과: <출력 폴더>/results.json, <종류>-<머리>-preview.png, <종류>-<머리>.pdf, <종류>-<머리>-pdf-1.png
// 견적 값은 모두 가상 값이다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { loadPlaywright, startVite, fillBasic, fillSales, downloadTo, launchBrowser, runPython, dismissOnboarding, parseArgs, acceptConfirmModal } from './lib/quote-driver.mjs';

const { positional, flags } = parseArgs(process.argv.slice(2), ['heads', 'footer']);
const OUT = resolve(positional[0] ?? '.work/header-ab');
const HEADS = String(flags.heads ?? 'classic,compact').split(',');
// --footer classic|compact : URL 에 &qdFooter= 를 붙여 하단 간격을 강제한다(생략하면 견적서 종류 기본값)
const FOOTER = flags.footer ? String(flags.footer) : '';
mkdirSync(OUT, { recursive: true });
const { chromium } = loadPlaywright();
const results = { heads: {}, failures: [] };

// exportPdf.ts 와 같은 값: A4 210×297mm, 여백 2mm. 한 장 모드는 용지를 이 칸에 비율 유지로 넣는다.
const AVAIL_W = 206;
const AVAIL_H = 293;
const PT_PER_MM = 72 / 25.4;

/** 용지 하나를 잰다: 머리 높이, 용지 크기, 한 장 배율, 본문 글자 pt */
const measurePaper = (page, root) => page.evaluate(({ root, AVAIL_W, AVAIL_H, PT_PER_MM }) => {
  const paper = document.querySelector(root);
  if (!paper) return null;
  const cs = getComputedStyle(paper);
  const w = paper.offsetWidth;
  const h = paper.offsetHeight;
  const imgW = w / h > AVAIL_W / AVAIL_H ? AVAIL_W : AVAIL_H * (w / h);
  const ptPerPx = (imgW / w) * PT_PER_MM;
  const table = paper.querySelector('table.qd-items');
  const pr = paper.getBoundingClientRect();
  const foot = paper.querySelector('.qd-foot');
  const notes = paper.querySelector('.qd-notes');
  const tableTop = table.getBoundingClientRect().top - pr.top;
  const head = tableTop - parseFloat(cs.paddingTop) - parseFloat(getComputedStyle(table).marginTop);
  const size = sel => {
    const els = [...paper.querySelectorAll(sel)].filter(e => e.textContent.trim());
    if (!els.length) return null;
    const px = Math.min(...els.map(e => parseFloat(getComputedStyle(e).fontSize)));
    return { px, pt: +(px * ptPerPx).toFixed(2) };
  };
  return {
    paperW: w,
    paperH: h,
    headH: Math.round(head),
    footH: foot ? +foot.getBoundingClientRect().height.toFixed(1) : null,
    notesToFoot: notes && foot ? +(foot.getBoundingClientRect().top - notes.getBoundingClientRect().bottom).toFixed(1) : null,
    tableTop: Math.round(tableTop),
    fitScale: +((imgW / AVAIL_W) * 100).toFixed(1), // 용지 폭에 맞췄을 때 대비 %
    ptPerPx: +ptPerPx.toFixed(4),
    text: {
      itemName: size('table.qd-items td.qd-item > b'),
      itemNote: size('table.qd-items .qd-note'),
      remark: size('table.qd-items td.qd-op-rmk div'),
      sectionNote: size('table.qd-items tr.qd-op-secnote div'),
      headValue: size('.qd-hd-v, .qd-three p'),
      referenceNote: size('.qd-notes p span'),
    },
  };
}, { root, AVAIL_W, AVAIL_H, PT_PER_MM });

/** PDF 글자 레이어의 글자 크기(pt): 특정 글자를 담은 줄의 크기와 전체 최소·중앙값 */
function pdfSizes(file) {
  const py = [
    'import sys,json,fitz,statistics',
    'd=fitz.open(sys.argv[1]);p=d[0];sizes=[];hits={}',
    'keys={"itemNote":"Application Server","itemName":"On-premise (4Core)","referenceNote":"무상 유지보수","sectionNote":"도메인 단위","remark":"이중화"}',
    'for b in p.get_text("dict")["blocks"]:',
    ' for l in b.get("lines",[]):',
    '  for s in l["spans"]:',
    '   t=s["text"].strip()',
    '   if not t: continue',
    '   sizes.append(round(s["size"],2))',
    '   for k,v in keys.items():',
    '    if v in t and k not in hits: hits[k]=round(s["size"],2)',
    'print(json.dumps({"pages":len(d),"min":min(sizes),"median":statistics.median(sizes),"hits":hits}))',
  ].join('\n');
  const r = runPython(['-c', py, file]);
  if (r.status !== 0) throw new Error(`PDF 글자 크기 읽기 실패: ${r.stderr}`);
  return JSON.parse(r.stdout);
}

function pdfPagesPng(file, prefix) {
  const py = 'import sys,fitz;d=fitz.open(sys.argv[1])\nfor i,p in enumerate(d): p.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False).save(f"{sys.argv[2]}-{i+1}.png")\nprint(len(d))';
  const r = runPython(['-c', py, file, prefix]);
  if (r.status !== 0) throw new Error(`PDF 렌더 실패: ${r.stderr}`);
  return Number(r.stdout.trim());
}

// 30자 넘는 긴 프로젝트명(줄바꿈이 어절 단위로 되는지 본다)
const PROJECT = '가상 전자계약 플랫폼 구축 및 그룹사 확산 2단계 고도화 사업';
const sealSection = page => page.locator('div.mt-5', { hasText: '대표이사명 옆 직인 영역' }).first();
const setSeal = async (page, label) => { await tab(page, /옵션/); await sealSection(page).locator('button', { hasText: label }).click(); await page.waitForTimeout(400); };
// 테스트 전용 가상 직인 이미지(빨간 테두리 원, 글자 없음, 실제 직인 아님). 업로드 칸으로 넣는다
const TEST_SEAL = join(OUT, 'test-seal.png');
runPython(['-c', `from PIL import Image, ImageDraw
im = Image.new('RGBA', (240, 240), (0, 0, 0, 0))
ImageDraw.Draw(im).ellipse((12, 12, 228, 228), outline=(198, 40, 40, 255), width=14)
im.save(r'${TEST_SEAL}')`]);
/**
 * 테스트 전용 가상 도장 4종(실제 직인 아님, 글자 없음): 크기·비율·여백이 다른 업로드에 맞게 그려지는지 본다.
 * round = 투명 원형 PNG 300px / wide = 가로 2:1 사각 PNG / bigjpg = 4000x3000 흰 배경 JPG / margin = 바깥 투명 여백이 큰 PNG
 */
const SEAL_VARIANTS = ['round', 'wide', 'bigjpg', 'margin'];
runPython(['-c', `from PIL import Image, ImageDraw
o = r'${OUT}'
red = (198, 40, 40, 255)
im = Image.new('RGBA', (300, 300), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.ellipse((8, 8, 292, 292), outline=red, width=16); d.ellipse((110, 110, 190, 190), fill=red); im.save(o + '/seal-v-round.png')
im = Image.new('RGBA', (400, 200), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.rectangle((6, 6, 394, 194), outline=red, width=12)
for k in range(5): d.rectangle((40 + k * 68, 60, 80 + k * 68, 140), fill=red)
im.save(o + '/seal-v-wide.png')
im = Image.new('RGB', (4000, 3000), (255, 255, 255)); d = ImageDraw.Draw(im)
d.ellipse((1500, 1000, 2500, 2000), outline=(190, 30, 30), width=60); d.ellipse((1850, 1350, 2150, 1650), fill=(190, 30, 30))
im.save(o + '/seal-v-bigjpg.jpg', quality=90)
im = Image.new('RGBA', (800, 800), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
d.ellipse((520, 80, 720, 280), outline=red, width=12); im.save(o + '/seal-v-margin.png')`]);
const variantFile = v => join(OUT, v === 'bigjpg' ? 'seal-v-bigjpg.jpg' : `seal-v-${v}.png`);

/** 4종을 차례로 올려 머리 캡처·PDF 를 만들고 비율·겹침·용량을 잰다 */
async function sealVariants(page, head) {
  const out = {};
  const sel = head === 'classic' ? '.qd-three' : '[data-testid="quote-head-compact"]';
  for (const v of SEAL_VARIANTS) {
    await removeSeal(page);
    await sealSection(page).locator('input[type="file"]').setInputFiles(variantFile(v));
    await page.waitForTimeout(900);
    await page.locator(`#preview-panel ${sel}`).first().screenshot({ path: join(OUT, `sealv-${head}-${v}-preview.png`) });
    const m = await page.evaluate(async sel => {
      const res = {};
      for (const [k, rootSel] of [['screen', '#preview-panel'], ['pdfView', '#pdf-preview-panel .qd-paper']]) {
        const root = document.querySelector(`${rootSel} ${sel}`) ?? document.querySelector(rootSel);
        const img = root?.querySelector('.qd-seal-img');
        if (!img) { res[k] = null; continue; }
        await img.decode().catch(() => {});
        const r = img.getBoundingClientRect();
        const cell = img.closest('.qd-hd-c')?.getBoundingClientRect();
        const texts = [];
        const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          if (!n.textContent.trim()) continue;
          const rg = document.createRange(); rg.selectNodeContents(n);
          if ([...rg.getClientRects()].some(q => q.width > 0 && q.right > r.left + 1 && q.left < r.right - 1 && q.bottom > r.top + 1 && q.top < r.bottom - 1)) texts.push(n.textContent.trim().slice(0, 20));
        }
        res[k] = {
          natural: [img.naturalWidth, img.naturalHeight],
          box: [+(r.width.toFixed(1)), +(r.height.toFixed(1))],
          ratioErrPct: +((Math.abs(r.width / r.height - img.naturalWidth / img.naturalHeight) / (img.naturalWidth / img.naturalHeight)) * 100).toFixed(2),
          srcKB: Math.round(img.src.length / 1024),
          overlapText: texts,
          lineHit: cell ? (r.top < cell.top + 1 || r.bottom > cell.bottom - 1 || r.right > cell.right - 1) : false,
        };
      }
      return res;
    }, sel);
    const pdf = join(OUT, `sealv-${head}-${v}.pdf`);
    await saveFitPdf(page, pdf);
    pdfPagesPng(pdf, join(OUT, `sealv-${head}-${v}-pdf`));
    runPython(['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]);W,H=im.size;im.crop((int(W*0.45),0,W,int(H*0.2))).save(sys.argv[2])', join(OUT, `sealv-${head}-${v}-pdf-1.png`), join(OUT, `sealv-${head}-${v}-pdfcrop.png`)]);
    out[v] = m;
    for (const k of ['screen', 'pdfView']) {
      const x = m[k];
      if (!x) { results.failures.push(`${head}/${v}/${k}: 직인 이미지가 없음`); continue; }
      if (x.ratioErrPct > 2) results.failures.push(`${head}/${v}/${k}: 직인 비율이 ${x.ratioErrPct}% 어긋남(찌그러짐)`);
      if (Math.max(...x.natural) > 512) results.failures.push(`${head}/${v}: 저장 이미지 긴 변 ${Math.max(...x.natural)}px (512 이하여야 함)`);
      if (x.overlapText.length || x.lineHit) results.failures.push(`${head}/${v}/${k}: 직인이 글자·표 선과 겹침 ${JSON.stringify(x)}`);
    }
    // 여백 큰 PNG 는 바깥 투명 여백을 잘라 거의 정사각(원 크기)이 되어야 한다
    if (v === 'margin' && m.screen && Math.abs(m.screen.natural[0] / m.screen.natural[1] - 1) > 0.05) results.failures.push(`margin: 여백이 잘리지 않음 ${m.screen.natural}`);
    if (v === 'wide' && m.screen && !(m.screen.box[0] > m.screen.box[1] * 1.8)) results.failures.push(`wide: 가로로 긴 직인이 정사각으로 그려짐 ${m.screen.box}`);
  }
  await removeSeal(page);
  await uploadSeal(page);
  return out;
}

const uploadSeal = async page => {
  await setSeal(page, '직인 표시');
  await sealSection(page).locator('input[type="file"]').setInputFiles(TEST_SEAL);
  await page.waitForTimeout(500);
};
const removeSeal = async page => {
  await setSeal(page, '직인 표시');
  const del = sealSection(page).getByRole('button', { name: /삭제|제거/ });
  if (await del.count()) { await del.first().click(); await page.waitForTimeout(400); }
};

const tab = async (page, re) => { await page.getByRole('button', { name: re }).first().click(); await page.waitForTimeout(400); };

/** 기준 시나리오 입력(구축형) */
async function fillScenario(page) {
  await fillBasic(page, '(주)가상정보');
  await fillSales(page);
  await tab(page, /옵션/);
  await page.locator('[data-branding="onprem"]').click();
  await acceptConfirmModal(page, '그대로 두고 바꾸기');
  await page.waitForTimeout(400);
  await tab(page, /기본 정보/);
  await page.locator('#onprem-project-name').fill(PROJECT);
  await tab(page, /항목/);
  for (const key of ['onpremLicenseProd', 'onpremLicenseDev', 'onpremIntegration', 'onpremIntegration', 'onpremIntegration', 'onpremTenant']) {
    await page.locator(`[data-quick-add="${key}"]`).click();
    await page.waitForTimeout(250);
  }
  const pct = page.locator('input[pattern="[0-9]*"]');
  await pct.nth(0).fill('50');
  await pct.nth(1).fill('85');
  const checks = page.locator('[data-testid="onprem-row-fields"] input[type="checkbox"]');
  const grades = ['특급', '고급', '중급'];
  for (let k = 0; k < 3; k++) {
    if (await checks.nth(2 + k).isChecked()) await checks.nth(2 + k).uncheck();
    await page.getByTestId('onprem-grade').nth(k).fill(grades[k]);
    await page.getByTestId('onprem-mm').nth(k).fill(String(2 + k * 0.5));
    await page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]').nth(2 + k).fill(String(12000000 - k * 2000000));
    await page.getByTestId('onprem-remark').nth(2 + k).fill(k === 0 ? '- 요구사항 분석·설계 포함' : '- 비상주');
  }
  await page.locator('xpath=//span[normalize-space()="단가 (정가)"]/following::input[1]').nth(5).fill('3000000');
  await page.getByTestId('onprem-remark').nth(0).fill('! 이중화 서버 기준\n- 운영계 구성');
  const licNote = page.locator('textarea[data-section-note="License"]');
  await licNote.fill((await licNote.inputValue()) + '\n! 가상 강조 참고 줄');
  await tab(page, /기본 정보/);
  await page.getByRole('button', { name: '구축형 문구 불러오기' }).first().click();
  await acceptConfirmModal(page, '바꾸기');
  await page.waitForTimeout(600);
  await uploadSeal(page);
}


/**
 * 촘촘한 머리의 줄 정렬 검사: ① 같은 줄(가로 선으로 나뉜 줄) 두 칸의 라벨 세로 중심 차이 ≤ 2px
 * ② 값이 없는 칸 0 ③ 한쪽만 있는 줄(solo) 수. 기준 시나리오는 두 열이 4줄씩이라 solo 가 0 이어야 한다.
 */
const headAlign = (page, sel) => page.evaluate(sel => {
  const root = document.querySelector(sel);
  const cells = [...root.querySelectorAll('.qd-hd-c')];
  const rows = new Map();
  for (const c of cells) {
    const t = Math.round(c.getBoundingClientRect().top);
    if (!rows.has(t)) rows.set(t, []);
    rows.get(t).push(c);
  }
  let maxLabelDiff = 0;
  const emptyCells = [];
  let solo = 0;
  for (const [, cs] of rows) {
    if (cs.length === 1) solo++;
    const centers = cs.map(c => {
      const k = c.querySelector('.qd-hd-k')?.getBoundingClientRect();
      return k ? k.top + k.height / 2 : NaN;
    });
    if (cs.length === 2 && centers.every(Number.isFinite)) maxLabelDiff = Math.max(maxLabelDiff, Math.abs(centers[0] - centers[1]));
    for (const c of cs) if (!c.querySelector('.qd-hd-v')?.textContent.trim()) emptyCells.push(c.textContent.trim().slice(0, 12) || '(빈 칸)');
  }
  return { rows: rows.size, rowH: [...rows.values()].map(cs => +cs[0].getBoundingClientRect().height.toFixed(2)), maxLabelDiff: +maxLabelDiff.toFixed(2), emptyCells, solo };
}, sel);
const checkAlign = (tag, a) => {
  if (a.maxLabelDiff > 2) results.failures.push(`${tag}: 같은 줄 라벨 세로 중심 차이 ${a.maxLabelDiff}px (2px 이하여야 함)`);
  if (a.emptyCells.length) results.failures.push(`${tag}: 내용 없는 칸 ${JSON.stringify(a.emptyCells)}`);
  if (a.solo) results.failures.push(`${tag}: 한쪽만 있는 줄 ${a.solo}개(기준 시나리오는 두 열이 같은 줄 수여야 함)`);
};

/**
 * 직인 3옵션(+「직인 표시」인데 이미지 없음)에서 머리 영역만 캡처한다(미리보기).
 * 대표이사 이름이 보이는지, 직인이 글자·표 선(칸 테두리)과 겹치지 않는지 본다.
 */
async function sealShots(page, head) {
  const out = {};
  for (const [key, label] of [['hidden', '숨김'], ['omitted', '직인 생략'], ['stampedNoImage', null], ['stamped', 'upload']]) {
    if (label === null) await removeSeal(page);
    else if (label === 'upload') await uploadSeal(page);
    else await setSeal(page, label);
    const sel = head === 'classic' ? '#preview-panel .qd-three' : '#preview-panel [data-testid="quote-head-compact"]';
    await page.locator(sel).first().screenshot({ path: join(OUT, `seal-${head}-${key}.png`) });
    out[key] = await page.evaluate(sel => {
      const root = document.querySelector(sel);
      const seal = root.querySelector('.qd-seal-img');
      const omit = root.querySelector('.qd-ceo-omit');
      const fake = root.querySelector('.qd-seal');
      const mark = root.querySelector('[data-testid="seal-omit-mark"]');
      const box = mark?.querySelector('.qd-hd-omit');
      const overlap = [];
      const lineHits = [];
      if (seal) {
        const r = seal.getBoundingClientRect();
        const hit = q => q.width > 0 && q.right > r.left + 1 && q.left < r.right - 1 && q.bottom > r.top + 1 && q.top < r.bottom - 1;
        // 글자: 머리 안 모든 글자 조각(직인 자신 제외)
        const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = tw.nextNode(); n; n = tw.nextNode()) {
          if (!n.textContent.trim()) continue;
          const rg = document.createRange();
          rg.selectNodeContents(n);
          if ([...rg.getClientRects()].some(hit)) overlap.push(n.textContent.trim().slice(0, 30));
        }
        // 표 선: 직인이 든 칸(또는 3칸 머리의 칸)의 테두리 안쪽에 있어야 한다
        // (3칸 머리는 바꾸지 않았으므로 촘촘한 머리만 본다)
        const cell = seal.closest('.qd-hd-c');
        const c = cell?.getBoundingClientRect();
        if (c && (r.top < c.top + 1 || r.bottom > c.bottom - 1 || r.right > c.right - 1)) lineHits.push({ seal: [r.top, r.bottom, r.right], cell: [c.top, c.bottom, c.right] });
      }
      return { ceo: root.textContent.includes('박미경'), seal: Boolean(seal), fake: Boolean(fake), omit: Boolean(omit), mark: Boolean(mark), boxBorder: box ? getComputedStyle(box).borderTopStyle : null, boxText: box ? box.textContent : null, boxSize: box ? [box.offsetWidth, box.offsetHeight] : null, boxZ: box ? getComputedStyle(box).zIndex : null, overlap, lineHits };
    }, sel);
    if (head === 'compact') {
      out[key].align = await headAlign(page, sel);
      out[key].headH = await page.evaluate(sel => Math.round(document.querySelector(sel).getBoundingClientRect().height), sel);
      checkAlign(`compact/seal-${key}`, out[key].align);
    }
  }
  return out;
}

/** 아주 긴 프로젝트명(두 줄 이상)이 어절 사이에서만 꺾이는지 본다. 줄마다 마지막 글자 뒤가 공백이거나 끝이어야 한다 */
const LONG_PROJECT = '가상 전자계약 플랫폼 구축 및 그룹사 확산 2단계 고도화 사업과 모바일 전자서명 연동, 문서 보관 체계 개선, 계열사 표준 서식 전환 지원, 그룹 공통 결재선 정비와 외부 기관 연계 전자문서 유통 기반 마련을 위한 단계별 확산 과제';
async function longProjectShot(page) {
  await tab(page, /기본 정보/);
  await page.locator('#onprem-project-name').fill(LONG_PROJECT);
  await page.waitForTimeout(500);
  await page.locator('#preview-panel [data-testid="quote-head-compact"]').first().screenshot({ path: join(OUT, 'head-compact-longproject.png') });
  const r = await page.evaluate(() => {
    const v = document.querySelector('#preview-panel [data-testid="onprem-project"] .qd-hd-v');
    const tn = document.createTreeWalker(v, NodeFilter.SHOW_TEXT).nextNode();
    const t = tn.textContent;
    const tops = [];
    for (let i = 0; i < t.length; i++) {
      const rg = document.createRange(); rg.setStart(tn, i); rg.setEnd(tn, i + 1);
      const q = rg.getClientRects()[0];
      tops.push(q ? Math.round(q.top) : null);
    }
    const badBreaks = [];
    let lines = 1;
    for (let i = 1; i < t.length; i++) {
      if (tops[i] !== null && tops[i - 1] !== null && tops[i] > tops[i - 1] + 4) {
        lines++;
        // 줄이 바뀐 자리: 앞 글자가 공백이거나 새 줄 첫 글자 앞이 공백이어야 한다
        if (t[i - 1] !== ' ' && t[i] !== ' ') badBreaks.push(t.slice(Math.max(0, i - 4), i + 4));
      }
    }
    return { lines, badBreaks };
  });
  r.align = await headAlign(page, '#preview-panel [data-testid="quote-head-compact"]');
  checkAlign('compact/긴 프로젝트명', r.align);
  await page.locator('#onprem-project-name').fill(PROJECT);
  await page.waitForTimeout(300);
  return r;
}
async function noProjectShot(page) {
  await tab(page, /기본 정보/);
  await page.locator('#onprem-project-name').fill('');
  await page.waitForTimeout(400);
  await page.locator('#preview-panel [data-testid="quote-head-compact"]').first().screenshot({ path: join(OUT, 'head-compact-noproject.png') });
  const row = await page.evaluate(() => Boolean(document.querySelector('#preview-panel [data-testid="onprem-project"]')));
  const align = await headAlign(page, '#preview-panel [data-testid="quote-head-compact"]');
  checkAlign('compact/프로젝트명 없음', align);
  await page.locator('#onprem-project-name').fill(PROJECT);
  await page.waitForTimeout(300);
  return { row, align };
}

async function saveFitPdf(page, file) {
  await page.evaluate(() => localStorage.setItem('eformsign_quote_pdf_layout', 'fit'));
  return downloadTo(page, async () => {
    await page.locator('button[title="PDF / 인쇄"]').click();
    const modal = page.getByTestId('notes-mismatch-modal');
    if (await modal.waitFor({ timeout: 2500 }).then(() => true, () => false)) await modal.getByRole('button', { name: '그대로 저장' }).click();
  }, file, 240000);
}

async function measureKind(page, kind, head) {
  const tag = `${kind}-${head}`;
  await page.waitForTimeout(600);
  const m = await measurePaper(page, '#pdf-preview-panel .qd-paper');
  const screen = await measurePaper(page, '#preview-panel');
  await page.locator('#preview-panel').first().screenshot({ path: join(OUT, `${tag}-preview.png`) });
  const pdf = join(OUT, `${tag}.pdf`);
  await saveFitPdf(page, pdf);
  const pages = pdfPagesPng(pdf, join(OUT, `${tag}-pdf`));
  const sizes = pdfSizes(pdf);
  const headUsed = await page.evaluate(() => (document.querySelector('#pdf-preview-panel [data-testid="quote-head-compact"]') ? 'compact' : 'classic'));
  if (headUsed !== head) results.failures.push(`${tag}: 머리 모양이 ${headUsed}`);
  if (pages !== 1) results.failures.push(`${tag}: fit PDF 가 ${pages}쪽`);
  return { pdfView: m, screen: screen && { headH: screen.headH }, pdf: sizes };
}

const vite = await startVite(Number(process.env.QB_PORT ?? 3027));
try {
  const browser = await launchBrowser(chromium);
  try {
    for (const head of HEADS) {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
      await ctx.addInitScript(() => { try { delete window.showSaveFilePicker; delete Window.prototype.showSaveFilePicker; } catch { /* 없음 */ } });
      const page = await ctx.newPage();
      page.on('dialog', d => d.accept());
      await page.goto(`${vite.base}/?bypass-auth&qdHeader=${head}${FOOTER ? `&qdFooter=${FOOTER}` : ''}`);
      await dismissOnboarding(page);
      await page.addStyleTag({ content: '[data-sonner-toaster]{display:none!important}' });
      await fillScenario(page);
      const onprem = await measureKind(page, 'onprem', head);
      onprem.seal = await sealShots(page, head);
      const sv = onprem.seal;
      // 두 머리 모두: 숨김·직인 생략이면 점선 네모 「직인 생략」(「(인)」 없음, 2026-12-17), 직인 표시(이미지 없음)면 이름만(3칸 머리도 2026-12-16 부터 같다)
      const markHead = true;
      // 점선 네모는 대표이사명 뒤 레이어: 52×26px(용지 px, 대표이사 줄 안), z-index 2. 절대 위치라 머리 높이는 그대로다
      const markOk = v => v.ceo && !v.seal && !v.omit && v.mark && v.boxBorder === 'dashed' && /^직인\s*생략$/.test(v.boxText ?? '') && v.boxSize?.[0] === 52 && v.boxSize?.[1] === 26 && Number(v.boxZ) >= 1;
      if (!(markHead ? markOk(sv.hidden) : (sv.hidden.ceo && !sv.hidden.seal && !sv.hidden.omit))) results.failures.push(`${head}: 직인 숨김 ${JSON.stringify(sv.hidden)}`);
      if (!(markHead ? markOk(sv.omitted) : (sv.omitted.omit && !sv.omitted.seal))) results.failures.push(`${head}: 직인 생략 ${JSON.stringify(sv.omitted)}`);
      if (!(sv.stampedNoImage.ceo && !sv.stampedNoImage.seal && !sv.stampedNoImage.omit && !sv.stampedNoImage.mark)) results.failures.push(`${head}: 직인 표시·이미지 없음 ${JSON.stringify(sv.stampedNoImage)}`);
      if (!(sv.stamped.seal && !sv.stamped.mark && sv.stamped.overlap.length === 0 && sv.stamped.lineHits.length === 0)) results.failures.push(`${head}: 직인 표시 ${JSON.stringify(sv.stamped)}`);
      if (Object.values(sv).some(v => v.fake)) results.failures.push(`${head}: 가짜 도장 그림(.qd-seal)이 그려짐`);
      if (head === 'compact') {
        onprem.sealVariants = await sealVariants(page, 'compact');
        onprem.longProject = await longProjectShot(page);
        if (onprem.longProject.badBreaks.length) results.failures.push(`긴 프로젝트명이 어절 중간에서 꺾임 ${JSON.stringify(onprem.longProject)}`);
        onprem.noProject = await noProjectShot(page);
        if (onprem.noProject.row) results.failures.push('프로젝트명이 비었는데 프로젝트 줄이 남음');
      }
      await tab(page, /옵션/);
      await page.locator('[data-branding="default"]').click();
      await acceptConfirmModal(page, '그대로 두고 바꾸기');
      const saas = await measureKind(page, 'saas', head);
      if (head === 'classic') saas.sealVariants = await sealVariants(page, 'classic');
      results.heads[head] = { onprem, saas };
      console.log(head, JSON.stringify({ onprem: onprem.pdfView, saas: saas.pdfView }));
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  vite.stop();
  if (results.heads.classic) {
    const cut = k => Object.fromEntries(Object.entries(results.heads).map(([h, v]) => {
      const base = results.heads.classic[k].pdfView.headH;
      return [h, { headH: v[k].pdfView.headH, reductionPct: +(((base - v[k].pdfView.headH) / base) * 100).toFixed(1), fitScale: v[k].pdfView.fitScale, pdfMinPt: v[k].pdf.min, pdfHits: v[k].pdf.hits }];
    }));
    results.headReduction = { onprem: cut('onprem'), saas: cut('saas') };
  }
  writeFileSync(join(OUT, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results.headReduction ?? {}, null, 1));
}
if (results.failures.length) { console.error('FAIL', results.failures); process.exit(1); }
