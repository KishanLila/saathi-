export interface UsageState {
  calls: Record<string, number>;
  updatedAt: string;
}

const KEY = "saathi.usage.v1";

export function loadUsage(): UsageState {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "") as UsageState;
  } catch {
    return { calls: {}, updatedAt: new Date().toISOString() };
  }
}

export function recordApiCall(provider: string): void {
  const state = loadUsage();
  state.calls[provider] = (state.calls[provider] || 0) + 1;
  state.updatedAt = new Date().toISOString();
  localStorage.setItem(KEY, JSON.stringify(state));
}

export function freeQuotaPercent(usage = loadUsage()): number {
  const calls = Object.values(usage.calls).reduce((sum, count) => sum + count, 0);
  return Math.min(100, Math.round((calls / 1000) * 100));
}

export function actionsMinutes(runs: { created_at: string; updated_at?: string; run_started_at?: string }[]): number {
  const ms = runs.reduce((sum, run) => {
    const start = new Date(run.run_started_at || run.created_at).getTime();
    const end = new Date(run.updated_at || run.created_at).getTime();
    return sum + Math.max(0, end - start);
  }, 0);
  return Math.round(ms / 60000);
}
