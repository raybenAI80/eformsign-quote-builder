import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { getSession, insert, from } = vi.hoisted(() => {
  const insert = vi.fn();
  return {
    getSession: vi.fn(),
    insert,
    from: vi.fn(() => ({ insert })),
  };
});

vi.mock('../lib/supabaseClient', () => ({
  supabase: { auth: { getSession }, from },
}));

import { logUsage, buildUsageRow } from './usageLog';
import { version } from '../../package.json';

const withSession = (email: string | undefined) =>
  getSession.mockResolvedValue({ data: { session: email ? { user: { email } } : null }, error: null });

describe('usageLog', () => {
  beforeEach(() => {
    getSession.mockReset();
    insert.mockReset();
    from.mockClear();
    insert.mockResolvedValue({ error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('buildUsageRow 는 공유 스키마 형태의 행을 만든다', () => {
    expect(buildUsageRow('pdf_export', 'a@forcs.com', { kind: 'single' })).toEqual({
      tool: 'quote-builder',
      action: 'pdf_export',
      user_email: 'a@forcs.com',
      client_version: version,
      meta: { kind: 'single' },
    });
  });

  it('세션 이메일로 usage_events 에 한 행을 넣는다', async () => {
    withSession('user@forcs.com');
    await logUsage('csv_export', { item_count: 3 });
    expect(from).toHaveBeenCalledWith('usage_events');
    expect(insert).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledWith({
      tool: 'quote-builder',
      action: 'csv_export',
      user_email: 'user@forcs.com',
      client_version: version,
      meta: { item_count: 3 },
    });
  });

  it('세션이 없으면 기록하지 않는다', async () => {
    withSession(undefined);
    await logUsage('pdf_export');
    expect(insert).not.toHaveBeenCalled();
  });

  it('VITE_USAGE_LOG_DISABLED=true 면 기록하지 않는다', async () => {
    vi.stubEnv('VITE_USAGE_LOG_DISABLED', 'true');
    withSession('user@forcs.com');
    await logUsage('pdf_export');
    expect(getSession).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it('insert 가 오류를 돌려줘도(테이블 없음 등) 던지지 않는다', async () => {
    withSession('user@forcs.com');
    insert.mockResolvedValue({ error: { message: 'relation "public.usage_events" does not exist' } });
    await expect(logUsage('pdf_export')).resolves.toBeUndefined();
  });

  it('insert 가 예외를 던져도 삼킨다', async () => {
    withSession('user@forcs.com');
    insert.mockRejectedValue(new Error('network down'));
    await expect(logUsage('pdf_export')).resolves.toBeUndefined();
  });

  it('getSession 이 실패해도 삼킨다', async () => {
    getSession.mockRejectedValue(new Error('auth broken'));
    await expect(logUsage('pdf_export')).resolves.toBeUndefined();
    expect(insert).not.toHaveBeenCalled();
  });
});
