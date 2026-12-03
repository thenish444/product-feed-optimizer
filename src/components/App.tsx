'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AppState } from '@/lib/state';
import { BRAND } from '@/lib/brand';
import { api } from './ui';
import StoreTab from './StoreTab';
import ProductsTab from './ProductsTab';
import TemplatesTab from './TemplatesTab';
import CreativesTab from './CreativesTab';
import PublishTab from './PublishTab';

const TABS = [
  { id: 'store', label: '1. Store' },
  { id: 'products', label: '2. Products' },
  { id: 'templates', label: '3. Templates' },
  { id: 'creatives', label: '4. Creatives' },
  { id: 'publish', label: '5. Publish' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export type Ctx = { state: AppState; refresh: () => Promise<void>; run: (kind: string) => Promise<void>; go: (t: Tab) => void; tick: number };

export default function App({ initial }: { initial: AppState }) {
  const [state, setState] = useState(initial);
  const [tab, setTab] = useState<Tab>(initial.settings.source ? 'products' : 'store');
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [now, setNow] = useState(() => new Date(initial.jobs[0]?.started_at || 0).getTime());

  const refresh = useCallback(async () => {
    try { setState(await api<AppState>('/api/state')); setTick((t) => t + 1); setNow(Date.now()); } catch (e) { setError((e as Error).message); }
  }, []);

  // Poll while a background task runs.
  useEffect(() => {
    if (!state.running) return;
    const t = setInterval(refresh, 2000);
    return () => clearInterval(t);
  }, [state.running, refresh]);

  const run = useCallback(async (kind: string) => {
    setError('');
    try { await api('/api/jobs', { method: 'POST', json: { kind } }); await refresh(); } catch (e) { setError((e as Error).message); }
  }, [refresh]);

  const ctx: Ctx = { state, refresh, run, go: setTab, tick };
  const job = state.running || state.jobs[0];
  const recentlyDone = job && !state.running && job.finished_at && now - new Date(job.finished_at).getTime() < 5 * 60_000;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-white">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2.5 font-semibold">
            <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg bg-ink font-mono text-sm text-white">F</span>
            {BRAND.appName}
          </div>
          <nav aria-label="Steps" className="flex flex-wrap gap-1.5">
            {TABS.map((t) => (
              <button key={t.id} type="button" className="chip !min-h-[38px]" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>
            ))}
          </nav>
        </div>
        {job && (state.running || recentlyDone) && (
          <div className={`border-t border-line px-4 py-2 text-[14px] md:px-6 ${job.status === 'error' ? 'bg-bad/10 text-bad' : job.status === 'done' ? 'bg-good/10' : 'bg-signal-soft'}`} aria-live="polite">
            <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-3">
              <strong className="capitalize">{job.kind.replace('-', ' ')}</strong>
              <span className="min-w-0 flex-1 truncate">{job.status === 'running' ? (job.message || 'Working…') : job.message}</span>
              {job.status === 'running' && job.total > 0 && (
                <span className="flex items-center gap-2">
                  <span className="h-1.5 w-40 overflow-hidden rounded-full bg-white"><span className="block h-full bg-signal transition-all" style={{ width: `${Math.round((job.progress / job.total) * 100)}%` }} /></span>
                  <span className="font-mono text-[13px]">{job.progress}/{job.total}</span>
                </span>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 md:px-6">
        {!state.passwordSet && <p role="alert" className="mb-4 rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">No <code>DASHBOARD_PASSWORD</code> is set. Anyone with this URL can change your catalogue. Set one before going live.</p>}
        {!state.publicUrlSet && <p className="mb-4 rounded-xl bg-ok/10 px-4 py-3 text-[14px]">Set <code>PUBLIC_URL</code> to this server&apos;s public address (for example https://feeds.yourbrand.com) so image and feed links work for Meta and Google.</p>}
        {error && <p role="alert" className="mb-4 rounded-xl bg-bad/10 px-4 py-3 text-[14px] text-bad">{error}</p>}
        {tab === 'store' && <StoreTab {...ctx} />}
        {tab === 'products' && <ProductsTab {...ctx} />}
        {tab === 'templates' && <TemplatesTab {...ctx} />}
        {tab === 'creatives' && <CreativesTab {...ctx} />}
        {tab === 'publish' && <PublishTab {...ctx} />}
      </main>

      {BRAND.showCredit && (
        <footer className="border-t border-line">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 px-6 py-5 text-sm text-muted">
            <span>Built by <a className="font-medium text-ink underline-offset-2 hover:underline" href={BRAND.creditUrl} target="_blank" rel="noreferrer">{BRAND.creditName}</a>, performance marketing for founders.</span>
            <a className="underline-offset-2 hover:underline" href={BRAND.repoUrl} target="_blank" rel="noreferrer">Open source on GitHub</a>
          </div>
        </footer>
      )}
    </div>
  );
}
