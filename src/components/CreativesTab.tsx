'use client';
import { useEffect, useState } from 'react';
import type { Ctx } from './App';
import { api, Card } from './ui';

type Item = { id: string; short_title: string; creative?: string; offer: string };

export default function CreativesTab({ state, run, go, tick }: Ctx) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: Item[] }>({ total: 0, items: [] });
  useEffect(() => { api<typeof data>(`/api/products?page=${page}&size=48`).then(setData).catch(() => {}); }, [page, tick]);

  if (!state.templates.length) return <Card title="Creatives"><p className="text-muted">Upload a PSD template first. <button type="button" className="text-signal hover:underline" onClick={() => go('templates')}>Go to Templates</button></p></Card>;
  const rendered = state.templates.reduce((s, t) => s + t.rendered, 0);
  const primary = state.templates.find((t) => t.options.primary) || state.templates[0];

  return (
    <div className="space-y-5">
      <Card title="Creatives" actions={<>
        <button type="button" className="btn btn-primary" disabled={Boolean(state.running)} onClick={() => run('render')}>Create or update images</button>
        <button type="button" className="btn btn-secondary" disabled={Boolean(state.running)} onClick={() => run('render-force')}>Re-create all</button>
        <a className="btn btn-secondary" href="/api/download/images.zip">Download ZIP</a>
        <a className="btn btn-secondary" href="/api/download/images.csv">Image links (CSV)</a>
      </>}>
        <p className="text-[15px] text-ink-2">{rendered} images across {state.templates.length} template{state.templates.length > 1 ? 's' : ''}. Only products whose data or template changed are redrawn. Each image has a public link on this server, which the feeds use.</p>
      </Card>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {data.items.map((p) => (
          <li key={p.id} className="overflow-hidden rounded-xl border border-line bg-white">
            {p.creative
              // eslint-disable-next-line @next/next/no-img-element
              ? <a href={p.creative} target="_blank" rel="noreferrer"><img src={p.creative} alt={p.short_title} loading="lazy" className="w-full bg-inset" style={{ aspectRatio: `${primary.width}/${primary.height}` }} /></a>
              : <div className="grid w-full place-items-center bg-inset text-[13px] text-muted" style={{ aspectRatio: `${primary.width}/${primary.height}` }}>Not created yet</div>}
            <p className="truncate px-2.5 py-2 text-[13px]" title={p.short_title}>{p.short_title}</p>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between text-[14px]">
        <span className="text-muted">Showing the main template · page {page} of {Math.max(1, Math.ceil(data.total / 48))}</span>
        <div className="flex gap-2">
          <button type="button" className="btn btn-secondary !min-h-[36px]" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <button type="button" className="btn btn-secondary !min-h-[36px]" disabled={page * 48 >= data.total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      </div>
    </div>
  );
}
