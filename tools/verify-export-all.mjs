// 출력물(PDF·PNG·미리보기) 브라우저 검증 일괄 실행기.
// 운영 번들과 같은 방식(CSS 가 <link> 로 서빙, 해시 파일)으로 NODE_ENV=development 빌드(?bypass-auth 가 통하게)를 만들어 vite preview 로 한 번만 띄우고
// (QB_BASE_URL) 검증 도구 13종을 차례로 실행한다. 하나라도 실패하면 exit 1. dev 서버는 CSS 가 <style> 이라 CSS 로드 결함을 못 잡으므로 기본으로 쓰지 않는다(--dev-server 로만).
//   1 verify-pagination    PDF 쪽 구성(한 장/여러 쪽)·메뉴·기억·병합·PNG
//   2 verify-payment-info  결제 정보 블록(Enterprise 견적에서만)
//   3 verify-seal-options  직인 표시 카드 순서·기본값·이미지 없으면 직인 없음·업로드하면 표시
//   4 verify-png-button    헤더 PNG 저장 버튼
//   5 verify-footer-copy   하단 강점 칸 문구 줄 나눔
//   6 verify-pdf-menu-copy PDF 저장 메뉴 문구
//   7 verify-business-overage Business 구독형 초과 단가 문구(견적일 기준 600→800원, 미리보기·PDF 글자)
//   8 verify-pdf-styles    저장 중 CSS 파일 요청이 404 여도 PDF·PNG 서식 유지(복제 iframe 의 CSS 재요청 실패)
//   9 verify-print         브라우저 인쇄(Ctrl+P): 쪽 수가 PDF 버튼과 같고 빈 쪽 없음·견적서만 나옴 (dev 서버 대상. 빌드 번들 대상은 verify-print.mjs 단독 실행)
//  10 verify-sum-area      합계 영역 금액 글자가 화면 DOM 과 같은 위치(「원」 겹침 없음) — 링크 CSS 상태의 PDF·PNG 를 화면 요소 크롭과 픽셀 비교
//  11 verify-saved-quotes 저장된 견적서(멀티 견적): 깨진 저장소에서도 앱이 뜸·저장 실패 안내·탭 두 개 동시 저장·구분 이름 왕복·50개 한도·긴 이름 행·PDF 글자 층 공백 검색(단일·병합)
//  12 verify-onprem       구축형 견적서: 종류 선택·빠른 추가·협의 필요 행·구분 소계·합계/총계/머리 견적금액 일치·금액 한 줄·PDF/PNG 파일 이름·PDF 글자
//  13 scenario-onprem-notes 구축형 참고사항 경로별(종류 버튼·새로고침·멀티 견적·템플릿·기록·초기화·버그 때 저장본): SaaS 문장 없음, 여러 줄 입력칸이 잘리지 않음
// 1~4 는 관찰값만 출력하는 도구라서 이 실행기가 결과(results.json·표준 출력)를 읽어 기대값과 대조한다. 5·6 은 도구가 직접 exit 1 한다.
//
// 실행: npm run verify:export [-- <출력 폴더>] [--only pagination,payment,seal,png,footer,menu,overage,styles,print,sumarea,savedquotes,onprem,onpremnotes] [--dev-server]
//   출력 폴더 기본값은 <저장소>/.work/verify-export. --only 의 값은 출력 폴더가 아니다(parseArgs).
//   환경변수 파일(.env·.env.local)은 저장소 루트에서, 없으면(worktree) 메인 체크아웃에서 찾아 읽는다. 값은 출력하지 않는다.
//     둘 다 없으면(CI) VITE_SUPABASE_URL·VITE_SUPABASE_ANON_KEY 는 호출자가 가짜 값으로 준다(앱이 없으면 throw 한다).
//   브라우저: PW_CHROME / CHROME_PATH, 없으면 ms-playwright 의 chrome-headless-shell, 그것도 없으면 playwright 기본 브라우저(resolveChrome).
//   python: QB_PYTHON, 없으면 Windows python / 그 외 python3. pymupdf·numpy·Pillow 가 있어야 한다. PYI(shim)는 쓰지 않는다.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ROOT, buildBypassBundle, parseArgs, resolveChrome, runPython, startPreview, startVite, tempBuildDir } from './lib/quote-driver.mjs';

// --only 의 값(`a,b`)을 출력 폴더로 오인하지 않는다. 예전에는 `--only a,b` 의 값이 출력 폴더 이름이 되어 저장소 루트에 `seal,png,footer` 폴더가 생겼다.
const { positional, flags } = parseArgs(process.argv.slice(2), ['only']);
if (positional.length > 1) { console.error(`출력 폴더는 하나만 줄 수 있다: ${positional.join(' ')}`); process.exit(1); }
if (flags.only === true || flags.only === '') { console.error('--only 에는 단계 이름을 쉼표로 이어 준다(예: --only seal,png).'); process.exit(1); }
const OUT = resolve(positional[0] ?? join(ROOT, '.work', 'verify-export'));
const ONLY = flags.only ? new Set(String(flags.only).split(',')) : null;
mkdirSync(OUT, { recursive: true });

// ---- 환경 준비 ----------------------------------------------------------------------------
function findEnvDirs() {
  const dirs = [ROOT];
  // worktree 면 메인 체크아웃(git 공용 디렉터리의 부모)도 후보
  const r = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status === 0) dirs.push(dirname(r.stdout.trim()));
  return dirs;
}
const loaded = [];
for (const dir of findEnvDirs()) {
  for (const name of ['.env', '.env.local']) {
    const p = join(dir, name);
    if (existsSync(p) && !loaded.some(l => l.endsWith(name))) { process.loadEnvFile(p); loaded.push(p); }
  }
}
console.log('env 파일:', loaded.length ? loaded.join(', ') : '(없음)');

try {
  console.log('브라우저:', resolveChrome() ?? '(playwright 기본)');
} catch (e) { console.error(e.message); process.exit(1); }
const pyCheck = runPython(['-c', 'import fitz, numpy, PIL']);
if (pyCheck.status !== 0) { console.error('python 에 pymupdf(fitz)·numpy·Pillow 가 없다. PDF 분석 도구가 동작하지 않는다.\n' + (pyCheck.stderr ?? '')); process.exit(1); }

// ---- 기대값 대조 ---------------------------------------------------------------------------
const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const walk = (v, fn) => { if (Array.isArray(v)) v.forEach(x => walk(x, fn)); else if (v && typeof v === 'object') { fn(v); Object.values(v).forEach(x => walk(x, fn)); } };

function checkPagination(dir) {
  const f = [];
  const r = readJson(join(dir, 'results.json'));
  const S = r.steps;
  const pages = k => S[k]?.pdf?.pages;
  const eq = (name, got, want) => { if (got !== want) f.push(`${name}: ${got} (기대 ${want})`); };
  eq('fit3 PDF 쪽 수', pages('fit3'), 1);
  eq('paged3 PDF 쪽 수(3건은 1쪽)', pages('paged3'), 1);
  eq('paged3 저장된 방식', S.paged3?.stored, 'paged');
  eq('fit26 PDF 쪽 수(한 장)', pages('fit26'), 1);
  if (!(pages('paged26') >= 2)) f.push(`paged26 PDF 쪽 수: ${pages('paged26')} (기대 2 이상)`);
  if (!(pages('paged50') >= 3)) f.push(`paged50 PDF 쪽 수: ${pages('paged50')} (기대 3 이상)`);
  if (!(pages('public') >= 3)) f.push(`public PDF 쪽 수: ${pages('public')} (기대 3 이상)`);
  eq('병합 PDF 쪽 수(3건 견적 1쪽 + 26건 견적 2쪽)', pages('merge'), 3);
  eq('메뉴 열림 aria-expanded', S.menu?.expanded, 'true');
  eq('Esc 후 메뉴 수', S.menu?.afterEsc?.menu, 0);
  eq('바깥 클릭 후 메뉴 수', S.menu?.afterOutside?.menu, 0);
  eq('새로고침 후 기억된 방식', S.reload?.stored, 'paged');
  eq('Enter 로 저장 후 메뉴 닫힘', S['kbd-enter']?.menuClosed, true);
  eq('paged 모드에서도 PNG 는 한 장 이미지(너비)', S['png-in-paged-mode']?.width, 2246);
  // 구축형: 인건비가 쪽을 넘는 시나리오라 2쪽 이상, 이어지는 쪽마다 「(계속)」 구분 행 다음에 인건비 열 이름 행
  if (!(pages('onprem') >= 2)) f.push(`onprem PDF 쪽 수: ${pages('onprem')} (기대 2 이상)`);
  const cont = S.onprem?.laborCont ?? [];
  if (!cont.length) f.push('onprem: 인건비가 이어지는 쪽이 없음(시나리오가 쪽을 넘지 않음)');
  for (const c of cont) {
    if (!/계속/.test(c.firstRow)) f.push(`onprem 쪽 ${c.page}: 첫 행이 「(계속)」 구분 행이 아님 (${c.firstRow})`);
    if (!c.secondRowIsColHead) f.push(`onprem 쪽 ${c.page}: 인건비 열 이름 행이 다시 나오지 않음`);
  }
  walk(S, o => {
    if (o.ok === false) f.push('PDF 분석 실패(ok=false)');
    if (Array.isArray(o.dy)) for (const d of o.dy) {
      if (d.dy != null && Math.abs(Number(d.dy)) > 0.5) f.push(`글자 위치 어긋남 dy=${d.dy}mm (쪽 ${d.page})`);
      if (d.dxRight != null && Math.abs(Number(d.dxRight)) > 0.5) f.push(`글자 위치 어긋남 dxRight=${d.dxRight}mm (쪽 ${d.page})`);
    }
    if (o.clipped != null && o.clipped !== 0) f.push(`잘린 행 clipped=${o.clipped} (쪽 ${o.page})`);
    if (o.lastRowIsCat === true) f.push(`쪽 끝에 구분 행·열 이름 행만 남음 (쪽 ${o.page})`);
  });
  if (r.consoleErrors?.length) f.push(`콘솔 오류 ${r.consoleErrors.length}건`);
  return f;
}

function checkPayment(dir) {
  const f = [];
  const r = readJson(join(dir, 'results.json'));
  const S = r.steps;
  const hits = perPage => Object.values(perPage?.hits ?? {}); // 키는 검색어(인코딩이 깨질 수 있어 순서만 쓴다): 결제 정보, 신한은행, 사업자등록증
  const A = S['A-enterprise'], B = S['B-no-enterprise'];
  if (A?.preview?.payBlocks < 1) f.push('A: Enterprise 견적인데 미리보기에 결제 정보가 없음');
  if (!hits(A?.pdf?.perPage?.[0]).every(h => h >= 1)) f.push('A: Enterprise 견적 PDF 에 결제 정보 글자가 없음');
  if (B?.preview?.payBlocks !== 0) f.push('B: Enterprise 없는 견적인데 미리보기에 결제 정보가 있음');
  if (!hits(B?.pdf?.perPage?.[0]).every(h => h === 0)) f.push('B: Enterprise 없는 견적 PDF 에 결제 정보 글자가 있음');
  const C = S['C-paged26-no-enterprise'], D = S['D-paged26-enterprise'];
  const lastC = C?.preview?.pages?.at(-1), lastD = D?.preview?.pages?.at(-1);
  if (lastC?.hasPay !== false) f.push('C: Enterprise 없는 여러 쪽 견적의 마지막 쪽에 결제 정보가 있음');
  if (lastD?.hasPay !== true) f.push('D: Enterprise 여러 쪽 견적의 마지막 쪽에 결제 정보가 없음');
  if (lastD?.hasSum !== true) f.push('D: 마지막 쪽에 합계가 없음');
  for (const [k, s] of [['C', C], ['D', D]]) for (const p of s?.preview?.pages ?? []) if (p.clipped !== 0) f.push(`${k}: 쪽 ${p.page} 에 잘린 행 ${p.clipped}`);
  const E = S['E-merged']?.pdf;
  if (E?.pages !== 2) f.push(`E: 병합 PDF 쪽 수 ${E?.pages} (기대 2)`);
  if (!hits(E?.perPage?.[0]).every(h => h >= 1)) f.push('E: 병합 PDF 1쪽(Enterprise 견적)에 결제 정보가 없음');
  if (!hits(E?.perPage?.[1]).every(h => h === 0)) f.push('E: 병합 PDF 2쪽(Enterprise 없음)에 결제 정보가 있음');
  const F = S['F-history-snapshot'];
  if (!(F?.currentHasEnterprise >= 1)) f.push('F: 현재 견적에 Enterprise 가 없는 상태로 시나리오가 시작됨');
  if (F?.snapshotPreviewPayBlocks !== 0) f.push('F: 기록 스냅샷 미리보기가 현재 견적 기준으로 결제 정보를 그림');
  if (r.consoleErrors?.length) f.push(`콘솔 오류 ${r.consoleErrors.length}건`);
  return f;
}

function checkSeal(dir) {
  const f = [];
  const r = readJson(join(dir, 'results.json'));
  const order = c => c.cards.map(x => x.label.split('\n').pop());
  if (JSON.stringify(order(r.initial)) !== JSON.stringify(['숨김', '직인 생략', '직인 표시'])) f.push(`카드 순서 ${order(r.initial)} (기대 숨김·직인 생략·직인 표시)`);
  if (!r.initial.cards[0].selected) f.push('새 견적 기본값이 숨김이 아님');
  // 숨김(기본값)·직인 생략은 견적서 종류와 상관없이 「(인)」+점선 「직인 생략」(2026-12-16 일반 견적서도 구축형과 같게). 예전 글자 「(직인 생략)」은 없다
  const markOn = p => p && p.stamp === 0 && p.omitText === 0 && p.mark >= 1 && p.guide === 1;
  if (!markOn(r.initial.preview)) f.push(`기본값(숨김)인데 「직인 생략」 표시·안내가 없음 ${JSON.stringify(r.initial.preview)}`);
  if (!(r.pdf?.[2] && /: [1-9]\d* hit/.test(r.pdf[2]))) f.push(`기본값 PDF 에 「직인 생략」 표시 글자가 없음 ${r.pdf?.[2]}`);
  if (!markOn(r['select-직인 생략']?.preview)) f.push(`직인 생략을 골랐는데 「(인)」+점선 「직인 생략」이 안 보임 ${JSON.stringify(r['select-직인 생략']?.preview)}`);
  const st = r['select-직인 표시']?.preview;
  if (st?.stamp !== 0) f.push('직인 표시를 골랐지만 이미지가 없는데 직인이 그려짐');
  if (st?.mark || st?.guide) f.push('직인 표시(이미지 없음)인데 직인 생략 표시·안내가 남음');
  if (r.uploaded?.preview?.mark) f.push('직인 이미지를 올렸는데 직인 생략 표시가 함께 그려짐');
  if (st?.uploadHint !== 1) f.push('직인 표시 + 이미지 없음인데 편집기에 업로드 안내가 없음');
  if (!(r.uploaded?.preview?.stamp >= 1)) f.push('직인 이미지를 올렸는데 견적서에 직인이 안 보임');
  for (const k of ['initial', 'select-직인 생략', 'select-직인 표시', 'uploaded', 'select-숨김', 'afterReset']) {
    if (r[k]?.preview?.fakeStamp) f.push(`${k}: 가짜 도장 그림(.qd-seal)이 그려짐`);
  }
  const hid = r['select-숨김']?.preview;
  if (!markOn(hid)) f.push(`숨김을 골랐는데 「직인 생략」 표시가 없거나 직인 이미지가 남음 ${JSON.stringify(hid)}`);
  for (const k of ['hidden', 'omitted']) {
    const o = r.onprem?.[k];
    if (!(o?.mark && o.text === '(인)직인생략' && o.border === 'dashed' && o.guide === 1 && o.size?.[0] === 52 && o.size?.[1] === 26 && Number(o.z) >= 1)) f.push(`구축형 ${k}: 「(인)」+점선 「직인 생략」 레이어(52×26, 위에 얹힘) 또는 안내가 없음 ${JSON.stringify(o)}`);
  }
  const ost = r.onprem?.stamped;
  if (ost?.mark || ost?.guide) f.push('구축형 직인 표시(이미지 없음)인데 직인 생략 표시·안내가 남음');
  for (const k of ['hidden', 'omitted', 'stamped']) if (r.onprem?.[k]?.fake) f.push(`구축형 ${k}: 가짜 도장 그림이 그려짐`);
  // 초기화는 회사·옵션 설정(직인 표시 방식·이미지)을 유지한다(2026-12-15 편집기 점검 1번)
  if (!r.afterReset?.cards?.[2]?.selected) f.push('초기화 뒤 직인 표시 선택이 유지되지 않음');
  if (!(r.afterReset?.preview?.stamp >= 1)) f.push('초기화 뒤 직인 이미지가 유지되지 않음');
  return f;
}

function checkPng(text) {
  const f = [];
  if (!/버튼 개수\(1440\): 1 \| 보임: true/.test(text)) f.push('1440px 에서 PNG 버튼이 1개로 보이지 않음');
  const m = /다운로드 파일명: (.+?\.png) .*이미지 크기: (\d+)x(\d+)/.exec(text);
  if (!m) f.push('PNG 다운로드 결과를 찾지 못함');
  else if (!(Number(m[3]) > Number(m[2]))) f.push(`PNG 크기 ${m[2]}x${m[3]} (세로가 가로보다 커야 함)`);
  if (!/미리보기 끈 상태: 다운로드됨 .+\.png \d+x\d+/.test(text)) f.push('미리보기를 끈 상태에서 PNG 저장이 안 됨');
  if (/실패|오류|Error/.test(text.replace(/Browserslist.*/g, ''))) f.push('출력에 실패·오류 문구가 있음');
  return f;
}

// ---- 실행 ----------------------------------------------------------------------------------
const STEPS = [
  { key: 'pagination', tool: 'verify-pagination.mjs', check: dir => checkPagination(dir) },
  { key: 'payment', tool: 'verify-payment-info.mjs', check: dir => checkPayment(dir) },
  { key: 'seal', tool: 'verify-seal-options.mjs', check: dir => checkSeal(dir) },
  { key: 'png', tool: 'verify-png-button.mjs', check: (dir, stdout) => checkPng(stdout) },
  { key: 'footer', tool: 'verify-footer-copy.mjs', check: () => [] },
  { key: 'menu', tool: 'verify-pdf-menu-copy.mjs', check: () => [] },
  { key: 'overage', tool: 'verify-business-overage.mjs', check: () => [] },
  { key: 'styles', tool: 'verify-pdf-styles.mjs', check: () => [] },
  { key: 'print', tool: 'verify-print.mjs', check: () => [] },
  { key: 'sumarea', tool: 'verify-sum-area.mjs', check: () => [] },
  { key: 'savedquotes', tool: 'verify-saved-quotes.mjs', check: () => [] },
  { key: 'onprem', tool: 'verify-onprem.mjs', check: () => [] },
  { key: 'onpremnotes', tool: 'scenario-onprem-notes.mjs', check: () => [] },
];

const port = Number(process.env.QB_PORT ?? 3019);
let buildDir = null;
let vite;
if (flags['dev-server']) {
  vite = await startVite(port);
} else {
  buildDir = tempBuildDir('export');
  const t0 = Date.now();
  console.log('번들 빌드(NODE_ENV=development) ...');
  buildBypassBundle(buildDir);
  console.log(`빌드 완료 (${Math.round((Date.now() - t0) / 1000)}s)`);
  vite = await startPreview(buildDir, port);
}
process.env.QB_BASE_URL = vite.base;
console.log('대상 서버:', flags['dev-server'] ? 'vite dev 서버(CSS 가 <style> — 운영과 다름)' : 'vite preview(빌드 번들, CSS 가 <link>)', vite.base);
const summary = [];
try {
  for (const step of STEPS) {
    if (ONLY && !ONLY.has(step.key)) continue;
    const dir = join(OUT, step.key);
    mkdirSync(dir, { recursive: true });
    const t0 = Date.now();
    console.log(`\n== ${step.key} (${step.tool}) ...`);
    const r = spawnSync(process.execPath, [join(ROOT, 'tools', step.tool), dir], { cwd: ROOT, encoding: 'utf8', timeout: 12 * 60 * 1000, maxBuffer: 64 * 1024 * 1024 });
    const stdout = r.stdout ?? '';
    writeFileSync(join(dir, 'output.log'), stdout + '\n--- stderr ---\n' + (r.stderr ?? ''));
    const failures = [];
    if (r.status !== 0) failures.push(`도구 종료 코드 ${r.status}${r.error ? ' ' + r.error.message : ''}`);
    else {
      try { failures.push(...step.check(dir, stdout)); } catch (e) { failures.push(`결과 해석 실패: ${e.message}`); }
    }
    const sec = Math.round((Date.now() - t0) / 1000);
    summary.push({ key: step.key, ok: failures.length === 0, sec, failures });
    console.log(failures.length ? `   FAIL (${sec}s)\n   - ${failures.join('\n   - ')}` : `   PASS (${sec}s)`);
  }
} finally {
  vite.stop();
  if (buildDir) rmSync(buildDir, { recursive: true, force: true });
}

writeFileSync(join(OUT, 'summary.json'), JSON.stringify(summary, null, 2));
console.log('\n=== verify:export 요약 ===');
for (const s of summary) console.log(`${s.ok ? 'PASS' : 'FAIL'}  ${s.key.padEnd(11)} ${s.sec}s`);
console.log('결과 폴더:', OUT);
if (summary.length === 0) { console.error('실행한 단계가 없다(--only 값을 확인하라).'); process.exit(1); }
process.exit(summary.every(s => s.ok) ? 0 : 1);
