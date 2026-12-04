'use client';
import { useCallback, useEffect, useState } from 'react';
import type { Ctx } from './App';
import { api, Card, Notice, Pill } from './ui';

type Item = {
  id: string; title: string; seo_title: string; short_title: string; short_description: string; offer: string;
  overrides: Record<string, unknown>; image?: string; link: string; price?: number; sale_price?: number; currency?: string;
  availability: string; brand?: string; issues: { code: string; level: string; message: string }[]; creative?: string;
};

function money(v: number | undefined, cur?: string) {
  if (!v) return '–';
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur || 'USD', maximumFractionDigits: v % 1 ? 2 : 0 }).format(v); } catch { return `${v}`; }
}

export default function ProductsTab({ state, refresh, run, tick }: Ctx) {
  const [q, setQ] = useState('');
  const [issue, setIssue] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: Item[] }>({ total: 0, items: [] });
  const [edit, setEdit] = useState<Item | null>(null);
  const s = state.settings;
  const [offer, setOffer] = useState({ onSale: s.offerOnSale, def: s.offerDefault, min: s.minDiscount });

  const [reload, setReload] = useState(0);
  const load = useCallback(() => setReload((n) => n + 1), []);
  useEffect(() => {
    let live = true;
    api<{ total: number; items: Item[] }>(`/api/products?q=${encodeURIComponent(q)}&issue=${issue}&page=${page}&size=40`).then((d) => { if (live) setData(d); }).catch(() => {});
    return () => { live = false; };
  }, [q, issue, page, tick, reload]);

  const h = state.health;
  if (!state.productCount) return <Card title="Products"><p className="text-muted">No products yet. Connect your store in step 1.</p></Card>;

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
        <Card title="Feed health" actions={<span className={`font-mono text-3xl font-semibold ${h.score >= 85 ? 'text-good' : h.score >= 60 ? 'text-ok' : 'text-bad'}`}>{h.score}<span className="text-base text-muted">/100</span></span>}>
          <p className="text-[14px] text-ink-2">{h.total} products · {h.errorProducts} with errors · {h.warningProducts} with warnings · {state.onSale} on sale</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            <button type="button" className="chip !min-h-[32px] !text-[13px]" aria-pressed={issue === ''} onClick={() => { setIssue(''); setPage(1); }}>All</button>
            <button type="button" className="chip !min-h-[32px] !text-[13px]" aria-pressed={issue === 'any'} onClick={() => { setIssue('any'); setPage(1); }}>Needs fixing</button>
            {h.issues.slice(0, 10).map((i) => (
              <button key={i.code} type="button" className="chip !min-h-[32px] !text-[13px]" aria-pressed={issue === i.code} onClick={() => { setIssue(i.code); setPage(1); }} title={i.message}>
                <span className={`mr-1.5 inline-block h-2 w-2 rounded-full ${i.level === 'error' ? 'bg-bad' : i.level === 'warning' ? 'bg-ok' : 'bg-line-strong'}`} />{i.message.split(':')[0]} · {i.count}
              </button>
            ))}
          </div>
        </Card>
        <Card title="AI copy" actions={state.ai.configured ? <Pill tone="good">{state.ai.label}</Pill> : <Pill>Not set up</Pill>}>
          <p className="text-[14px] text-ink-2">Writes Google-ready titles, a short title (≈{state.textLimits.short} characters) and a one-line description (≈{state.textLimits.desc} characters) sized to your template, and fills in colour, gender, material and category. Edits you make by hand are never overwritten.</p>
          {state.ai.configured ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className="btn btn-primary" disabled={Boolean(state.running)} onClick={() => run('ai')}>Write copy for new and changed</button>
              <button type="button" className="btn btn-secondary" disabled={Boolean(state.running)} onClick={() => run('ai-all')}>Rewrite all</button>
            </div>
          ) : <div className="mt-3"><Notice>{state.hosted ? <>To write titles and descriptions with AI, <a className="font-semibold underline" href={`${state.hosted.keysUrl}#gemini`}>add a Gemini, OpenAI or Claude key in Your keys</a>, then reload this page.</> : <>Add <code>AI_PROVIDER</code> (gemini, openai or anthropic) and <code>AI_API_KEY</code> to your <code>.env</code> and restart.</>}</Notice></div>}
        </Card>
      </div>

      <Card title="Offer on the creatives">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_140px_auto] md:items-end">
          <div><label className="label" htmlFor="os">When a product is on sale</label><input id="os" className="input" value={offer.onSale} onChange={(e) => setOffer({ ...offer, onSale: e.target.value })} placeholder="{discount}% OFF" /></div>
          <div><label className="label" htmlFor="od">Otherwise (empty hides the offer)</label><input id="od" className="input" value={offer.def} onChange={(e) => setOffer({ ...offer, def: e.target.value })} placeholder="Free shipping" /></div>
          <div><label className="label" htmlFor="om">Min. discount %</label><input id="om" type="number" min={0} max={90} className="input" value={offer.min} onChange={(e) => setOffer({ ...offer, min: Number(e.target.value) || 0 })} /></div>
          <button type="button" className="btn btn-secondary" onClick={async () => { await api('/api/settings', { method: 'POST', json: { offerOnSale: offer.onSale, offerDefault: offer.def, minDiscount: offer.min } }); await refresh(); }}>Save</button>
        </div>
        <p className="mt-2 text-[13px] text-muted"><code>{'{discount}'}</code> becomes the percentage off. You can also set an offer per product below; type a dash (-) to hide it for that product.</p>
      </Card>

      <Card title={`Products (${data.total})`} actions={<input aria-label="Search products" placeholder="Search" className="input !min-h-[38px] !w-56 !py-1.5" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />}>
        <div className="overflow-x-auto">
          <table className="w-full text-[14px]">
            <thead><tr className="text-left text-[13px] text-muted"><th className="py-2 pr-3">Product</th><th className="px-3">Ad title</th><th className="px-3">Offer</th><th className="px-3 text-right">Price</th><th className="px-3">Issues</th><th /></tr></thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id} className="border-t border-line align-top">
                  <td className="py-2.5 pr-3">
                    <div className="flex gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {p.image ? <img src={p.image} alt="" className="h-12 w-12 shrink-0 rounded-md bg-inset object-cover" loading="lazy" /> : <span className="h-12 w-12 shrink-0 rounded-md bg-inset" />}
                      <div className="min-w-0 max-w-[340px]">
                        <p className="truncate font-medium" title={p.seo_title}>{p.seo_title}</p>
                        <p className="truncate text-[12px] text-muted">{p.id}{p.brand ? ` · ${p.brand}` : ''}{p.availability !== 'in stock' ? ` · ${p.availability}` : ''}</p>
                      </div>
                    </div>
                  </td>
                  <td className="max-w-[220px] px-3 py-2.5"><p className="truncate" title={p.short_title}>{p.short_title}</p><p className="truncate text-[12px] text-muted" title={p.short_description}>{p.short_description}</p></td>
                  <td className="px-3 py-2.5">{p.offer ? <Pill tone="signal">{p.offer}</Pill> : <span className="text-muted">–</span>}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono">{p.sale_price ? <><span className="text-good">{money(p.sale_price, p.currency)}</span> <s className="text-muted">{money(p.price, p.currency)}</s></> : money(p.price, p.currency)}</td>
                  <td className="px-3 py-2.5">
                    {p.issues.filter((i) => i.level !== 'tip').length === 0 ? <Pill tone="good">OK</Pill> : (
                      <span title={p.issues.map((i) => `• ${i.message}`).join('\n')}>
                        <Pill tone={p.issues.some((i) => i.level === 'error') ? 'bad' : 'ok'}>{p.issues.filter((i) => i.level !== 'tip').length} issue{p.issues.filter((i) => i.level !== 'tip').length > 1 ? 's' : ''}</Pill>
                      </span>
                    )}
                  </td>
                  <td className="px-1 py-2.5"><button type="button" className="btn btn-secondary !min-h-[34px] !px-3 !text-[13px]" onClick={() => setEdit(p)}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex items-center justify-between text-[14px]">
          <span className="text-muted">Page {page} of {Math.max(1, Math.ceil(data.total / 40))}</span>
          <div className="flex gap-2">
            <button type="button" className="btn btn-secondary !min-h-[36px]" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <button type="button" className="btn btn-secondary !min-h-[36px]" disabled={page * 40 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      </Card>

      {edit && <EditDialog item={edit} onClose={() => setEdit(null)} onSaved={async () => { setEdit(null); load(); await refresh(); }} limits={state.textLimits} />}
    </div>
  );
}

function EditDialog({ item, onClose, onSaved, limits }: { item: Item; onClose: () => void; onSaved: () => void; limits: { short: number; desc: number } }) {
  const o = item.overrides as Record<string, string>;
  const [f, setF] = useState({ seo_title: o.seo_title || '', short_title: o.short_title || '', short_description: o.short_description || '', offer: o.offer || '', exclude: Boolean(item.overrides.exclude) });
  const field = (k: 'seo_title' | 'short_title' | 'short_description' | 'offer', label: string, placeholder: string, max?: number) => (
    <div>
      <label className="label" htmlFor={k}>{label}{max ? <span className="ml-2 font-normal text-muted">{f[k].length}/{max}</span> : null}</label>
      <input id={k} className="input" value={f[k]} placeholder={placeholder} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <div role="dialog" aria-modal="true" aria-label="Edit product" className="fixed inset-0 z-30 grid place-items-center bg-black/30 p-3" onClick={onClose}>
      <div className="card max-h-[90vh] w-full max-w-xl overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-semibold">{item.title}</h2>
        <p className="mb-4 text-[13px] text-muted">Leave a field empty to use the store data or AI copy.</p>
        <div className="space-y-3">
          {field('seo_title', 'Feed title (Google and Meta)', item.title, 150)}
          {field('short_title', 'Title on the creative', item.short_title, limits.short)}
          {field('short_description', 'Line on the creative', item.short_description, limits.desc)}
          {field('offer', 'Offer on the creative (- hides it)', item.offer || 'Uses the offer rule')}
          <label className="flex items-center gap-3 text-[15px]"><input type="checkbox" className="h-5 w-5" checked={f.exclude} onChange={(e) => setF({ ...f, exclude: e.target.checked })} /> Leave this product out of feeds</label>
        </div>
        {item.issues.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-[13px] text-ink-2">{item.issues.map((i) => <li key={i.code}>{i.message}</li>)}</ul>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn-primary" onClick={async () => { await api(`/api/products/${encodeURIComponent(item.id)}`, { method: 'PATCH', json: f }); onSaved(); }}>Save</button>
        </div>
      </div>
    </div>
  );
}
