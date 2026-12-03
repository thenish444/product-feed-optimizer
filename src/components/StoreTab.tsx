'use client';
import { useState } from 'react';
import type { SourceType } from '@/lib/types';
import type { Ctx } from './App';
import { api, Card, Notice, Pill } from './ui';

type Detection = { type: SourceType; url: string; label: string; note: string; alternatives: SourceType[] };
const LABEL: Record<SourceType, string> = { shopify: 'Shopify (standard)', woocommerce: 'WooCommerce (standard)', feed: 'Product feed link (XML, CSV, TSV or JSON)', scrape: 'Read product pages from the website' };

export default function StoreTab({ state, refresh, run, go }: Ctx) {
  const src = state.settings.source;
  const [url, setUrl] = useState(src?.url || '');
  const [det, setDet] = useState<Detection | null>(null);
  const [type, setType] = useState<SourceType>(src?.type || 'shopify');
  const [feedUrl, setFeedUrl] = useState(src?.type === 'feed' ? src.url : '');
  const [pattern, setPattern] = useState(src?.urlPattern || '');
  const [maxPages, setMaxPages] = useState(src?.maxPages || 500);
  const [currency, setCurrency] = useState(state.settings.currencyOverride || '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function detectStore() {
    setBusy(true); setErr(''); setDet(null);
    try { const d = await api<Detection>('/api/store/detect', { method: 'POST', json: { url } }); setDet(d); setType(d.type); if (d.type === 'feed') setFeedUrl(d.url); }
    catch (e) { setErr((e as Error).message); }
    setBusy(false);
  }

  async function save() {
    setErr('');
    const base = det?.url || src?.url || url;
    const source = type === 'feed' ? { type, url: feedUrl } : type === 'scrape' ? { type, url: base, urlPattern: pattern || undefined, maxPages } : { type, url: base };
    if (type === 'feed' && !/^https?:\/\//.test(feedUrl)) { setErr('Paste the full feed URL, starting with https://'); return; }
    await api('/api/settings', { method: 'POST', json: { source, currencyOverride: currency.trim().toUpperCase() || undefined } });
    await refresh();
    await run('sync');
  }

  const options: SourceType[] = det ? [det.type, ...det.alternatives.filter((a) => a !== det.type)] : src ? [src.type, ...(['shopify', 'woocommerce', 'feed', 'scrape'] as SourceType[]).filter((t) => t !== src.type)] : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
      <Card title="Connect your store">
        <p className="mb-4 text-[15px] text-ink-2">Paste your website, Shopify store or feed URL. The tool detects the best way to read your products.</p>
        <div className="flex flex-wrap gap-2">
          <input className="input min-w-[240px] flex-1" placeholder="yourbrand.com or https://…/feed.xml" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && url && detectStore()} />
          <button type="button" className="btn btn-primary" disabled={!url || busy} onClick={detectStore}>{busy ? 'Checking…' : 'Detect'}</button>
        </div>
        {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}
        {det && <div className="mt-4"><Notice><strong>{det.label}.</strong> {det.note}</Notice></div>}

        {options.length > 0 && (
          <fieldset className="mt-5">
            <legend className="label">How should products be read?</legend>
            <div className="space-y-2">
              {options.map((o, i) => (
                <label key={o} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${type === o ? 'border-ink' : 'border-line'}`}>
                  <input type="radio" name="src" className="mt-1 accent-[var(--color-ink)]" checked={type === o} onChange={() => setType(o)} />
                  <span><span className="font-medium">{LABEL[o]}</span>{i === 0 && det && <Pill tone="signal">Recommended</Pill>}
                    <span className="block text-[13px] text-muted">{o === 'shopify' ? 'Every product and variant from the store’s public catalogue, with stock and prices.' : o === 'woocommerce' ? 'Products from the WooCommerce Store API.' : o === 'feed' ? 'Use a feed you already have, from your platform, an app or a custom export.' : 'Finds product pages in the sitemap and reads schema.org product data. Works with most custom sites.'}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {type === 'feed' && options.length > 0 && (
          <div className="mt-4"><label className="label" htmlFor="feed">Feed URL</label><input id="feed" className="input" placeholder="https://yourbrand.com/feeds/google.xml" value={feedUrl} onChange={(e) => setFeedUrl(e.target.value)} /></div>
        )}
        {type === 'scrape' && options.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="pat">Product URL pattern (optional)</label><input id="pat" className="input" placeholder="/products/" value={pattern} onChange={(e) => setPattern(e.target.value)} /></div>
            <div><label className="label" htmlFor="max">Max product pages</label><input id="max" type="number" min={10} max={20000} className="input" value={maxPages} onChange={(e) => setMaxPages(Number(e.target.value) || 500)} /></div>
          </div>
        )}
        {options.length > 0 && (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="cur">Currency (if the store doesn&apos;t say)</label><input id="cur" className="input" placeholder="INR" maxLength={3} value={currency} onChange={(e) => setCurrency(e.target.value)} /></div>
          </div>
        )}
        {options.length > 0 && <button type="button" className="btn btn-primary mt-5" disabled={Boolean(state.running)} onClick={save}>Save and sync products</button>}
      </Card>

      <div className="space-y-5">
        <Card title="Sync">
          {src ? (
            <>
              <p className="text-[15px]"><strong>{LABEL[src.type]}</strong><br /><span className="break-all text-ink-2">{src.url}</span></p>
              {state.lastSync
                ? <p className="mt-3 text-[14px] text-ink-2">Last sync {new Date(state.lastSync.at).toLocaleString()}: {state.lastSync.total} products ({state.lastSync.added} new, {state.lastSync.changed} changed, {state.lastSync.removed} removed).</p>
                : <p className="mt-3 text-[14px] text-muted">Not synced yet.</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-secondary" disabled={Boolean(state.running)} onClick={() => run('sync')}>Sync now</button>
                {state.productCount > 0 && <button type="button" className="btn btn-secondary" onClick={() => go('products')}>Review products</button>}
              </div>
              <label className="mt-5 block text-[14px]">
                <span className="label">Automatic updates</span>
                <select className="input" value={state.settings.syncHours} onChange={async (e) => { await api('/api/settings', { method: 'POST', json: { syncHours: Number(e.target.value) } }); refresh(); }}>
                  {[0, 1, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 0 ? 'Off' : `Every ${h} hour${h > 1 ? 's' : ''}`}</option>)}
                </select>
                <span className="mt-1 block text-[13px] text-muted">Each run re-reads the store, updates changed products and their images, and pushes to Meta or Google if you switched that on in Publish.</span>
              </label>
            </>
          ) : <p className="text-[15px] text-muted">Connect a store to start.</p>}
        </Card>
      </div>
    </div>
  );
}
