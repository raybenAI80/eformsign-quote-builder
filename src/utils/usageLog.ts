import { supabase } from '../lib/supabaseClient';
import { version as APP_VERSION } from '../../package.json';

/**
 * Usage counting for the shared `public.usage_events` table (see supabase/usage_events.sql).
 *
 * Records only which feature was used. Callers must pass non-sensitive meta only
 * (e.g. { kind: 'single' }, { item_count: 3 }) — never customer names, company names,
 * amounts, customer emails or quote content.
 *
 * Fire-and-forget: callers do `void logUsage(...)`. The returned promise never rejects,
 * so it can be awaited in tests without try/catch.
 */

export const USAGE_TOOL = 'quote-builder';

export type UsageAction =
  | 'pdf_export'
  | 'png_export'
  | 'csv_export'
  | 'json_export'
  | 'quote_save'
  | 'quote_temp_save';

export type UsageMeta = Record<string, string | number | boolean>;

export interface UsageRow {
  tool: typeof USAGE_TOOL;
  action: UsageAction;
  user_email: string;
  client_version: string;
  meta: UsageMeta;
}

export function buildUsageRow(action: UsageAction, userEmail: string, meta: UsageMeta = {}): UsageRow {
  return {
    tool: USAGE_TOOL,
    action,
    user_email: userEmail,
    client_version: String(APP_VERSION).slice(0, 20),
    meta,
  };
}

function isDisabled(): boolean {
  return import.meta.env.VITE_USAGE_LOG_DISABLED === 'true';
}

function devWarn(message: string, detail?: unknown): void {
  if (import.meta.env.DEV) console.warn(`[usageLog] ${message}`, detail ?? '');
}

export async function logUsage(action: UsageAction, meta: UsageMeta = {}): Promise<void> {
  try {
    if (isDisabled()) return;
    const { data } = await supabase.auth.getSession();
    const email = data?.session?.user?.email;
    if (!email) return;
    const { error } = await supabase.from('usage_events').insert(buildUsageRow(action, email, meta));
    // Table missing (not applied yet), RLS refusal, network failure: all ignored on purpose.
    if (error) devWarn('insert failed', error.message);
  } catch (err) {
    devWarn('logUsage threw', err);
  }
}
