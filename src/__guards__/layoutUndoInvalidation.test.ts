// 구축형 「○○ 구성으로 바꾸기/넣기」(ItemEditor applyLayout 의 run)는 품목 목록을 통째로 바꾸므로,
// 그 전에 떠 있던 품목 삭제 되돌리기를 무효로 만들어야 한다(invalidateItemUndo).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const source = readFileSync(join(process.cwd(), 'src/components/editors/ItemEditor.tsx'), 'utf8');

/** applyLayout 안의 `const run = () => { ... };` 본문을 중괄호 짝으로 잘라낸다 */
function runBodyOfApplyLayout(text: string): string {
  const start = text.indexOf('const applyLayout');
  expect(start).toBeGreaterThanOrEqual(0);
  const runAt = text.indexOf('const run = () => {', start);
  expect(runAt).toBeGreaterThan(start);
  let depth = 0;
  for (let i = text.indexOf('{', runAt); i < text.length; i++) {
    if (text[i] === '{') depth++;
    else if (text[i] === '}' && --depth === 0) return text.slice(runAt, i + 1);
  }
  throw new Error('run 본문의 끝을 찾지 못했다');
}

describe('구축형 구성 바꾸기와 삭제 되돌리기', () => {
  it('applyLayout 의 run 은 setItems 전에 invalidateItemUndo 를 부른다', () => {
    const body = runBodyOfApplyLayout(source);
    const inv = body.indexOf('invalidateItemUndo()');
    const set = body.indexOf('actions.setItems');
    expect(inv).toBeGreaterThanOrEqual(0);
    expect(set).toBeGreaterThanOrEqual(0);
    expect(inv).toBeLessThan(set);
  });
});
