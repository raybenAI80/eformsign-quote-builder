// 「재해복구」 행이 든 구축형 견적서 PDF/PNG 한 벌을 만든다(구분 칸 폭 확인용).
// 실행: node --env-file=<.env> [--env-file=<.env.local>] tools/capture-dr-row.mjs <출력 폴더>
// verify-export-all 과 같은 방식으로 번들을 만들고 scenario-onprem-extras(full)를 돌린다.
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { ROOT, buildBypassBundle, resolveChrome, startPreview, tempBuildDir } from './lib/quote-driver.mjs';

const out = resolve(process.argv[2] ?? join(ROOT, '.work', 'dr-rename'));
const chrome = resolveChrome();
if (chrome) process.env.PW_CHROME = chrome;
const buildDir = tempBuildDir('dr');
buildBypassBundle(buildDir);
const vite = await startPreview(buildDir, 3029);
try {
  const r = spawnSync(process.execPath, [join(ROOT, 'tools', 'scenario-onprem-extras.mjs'), '--base', vite.base, '--out', out, '--mode', 'full'], { cwd: ROOT, stdio: 'inherit', timeout: 10 * 60 * 1000 });
  process.exitCode = r.status ?? 1;
} finally {
  vite.stop();
}
