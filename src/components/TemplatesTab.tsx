'use client';
import { useEffect, useRef, useState } from 'react';
import type { Ctx } from './App';
import { BRAND } from '@/lib/brand';
import { api, Card, Notice, Pill } from './ui';

const REQUIRED = ['product', 'title'];
const ALL_ROLES = ['background', 'logo', 'product', 'title', 'description', 'price', 'sale_price', 'offer', 'cta'];

export default function TemplatesTab({ state, refresh, run }: Ctx) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sample, setSample] = useState<string[]>([]);

  useEffect(() => {
    api<{ items: { id: string }[] }>('/api/products?size=60').then((d) => {
      const ids = d.items.map((i) => i.id);
      setSample([ids[0], ids[Math.floor(ids.length / 2)], ids[ids.length - 1]].filter((v, i, a) => v && a.indexOf(v) === i));
    }).catch(() => {});
  }, [state.productCount]);

  async function upload(file?: File) {
    if (!file) return;
    setBusy(true); setErr('');
    const fd = new FormData();
    fd.append('file', file);
    try { await api('/api/templates', { method: 'POST', body: fd }); await refresh(); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
    if (fileRef.current) fileRef.current.value = '';
  }

  return (
    <div className="space-y-5">
      <Card title="PSD templates" actions={<>
        <a className="btn btn-secondary" href={`${BRAND.repoUrl}/blob/main/docs/psd-template-guide.md`} target="_blank" rel="noreferrer">PSD prep guide</a>
        <a className="btn btn-secondary" href={`${BRAND.repoUrl}/raw/main/docs/sample-template.psd`}>Sample PSD</a>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'Reading PSD…' : 'Upload PSD'}</button>
      </>}>
        <input ref={fileRef} type="file" accept=".psd" className="sr-only" onChange={(e) => upload(e.target.files?.[0])} />
        <p className="text-[15px] text-ink-2">Name your layers so the tool knows what to replace: {ALL_ROLES.map((r) => <code key={r} className="mx-0.5 rounded bg-inset px-1.5 py-0.5 text-[13px]">{r}</code>)}. Everything else is kept exactly as designed. Upload one PSD per size (1:1, 4:5, 9:16).</p>
        {err && <div className="mt-3"><Notice tone="error">{err}</Notice></div>}
      </Card>

      {state.templates.map((t) => {
        const missing = REQUIRED.filter((r) => !t.roles.includes(r as never));
        const missingFonts = t.fonts.filter((f) => !f.uploaded);
        return (
          <Card key={t.id} title={`${t.name} · ${t.width}×${t.height}`} actions={<>
            {t.options.primary ? <Pill tone="signal">Main image in Meta feed</Pill> : <button type="button" className="btn btn-secondary !min-h-[38px]" onClick={async () => { await api(`/api/templates/${t.id}`, { method: 'PATCH', json: { primary: true } }); refresh(); }}>Use as main image</button>}
            <button type="button" className="btn btn-secondary !min-h-[38px]" onClick={async () => { if (confirm(`Delete template "${t.name}" and its images?`)) { await api(`/api/templates/${t.id}`, { method: 'DELETE' }); refresh(); } }}>Delete</button>
          </>}>
            <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
              <div className="space-y-4">
                <div>
                  <p className="label">Layers found</p>
                  <div className="flex flex-wrap gap-1.5">{ALL_ROLES.map((r) => <Pill key={r} tone={t.roles.includes(r as never) ? 'good' : REQUIRED.includes(r) ? 'bad' : 'neutral'}>{t.roles.includes(r as never) ? '✓' : '–'} {r}</Pill>)}</div>
                  {missing.length > 0 && <p className="mt-2 text-[13px] text-bad">Missing required layer{missing.length > 1 ? 's' : ''}: {missing.join(', ')}.</p>}
                </div>
                {t.fonts.length > 0 && (
                  <div>
                    <p className="label">Fonts</p>
                    <ul className="space-y-1.5">{t.fonts.map((f) => <FontRow key={f.name} name={f.name} uploaded={f.uploaded} onDone={refresh} />)}</ul>
                    {missingFonts.length > 0 && <p className="mt-2 text-[13px] text-muted">Until a font is uploaded, Inter is used in its place.</p>}
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-[14px]"><span className="label">Product photo</span>
                    <select className="input" value={t.options.fit} onChange={async (e) => { await api(`/api/templates/${t.id}`, { method: 'PATCH', json: { fit: e.target.value } }); refresh(); }}>
                      <option value="contain">Fit inside the box</option><option value="cover">Fill the box (crop)</option>
                    </select>
                  </label>
                  <label className="text-[14px]"><span className="label">Position</span>
                    <select className="input" value={t.options.valign} onChange={async (e) => { await api(`/api/templates/${t.id}`, { method: 'PATCH', json: { valign: e.target.value } }); refresh(); }}>
                      <option value="center">Centred</option><option value="bottom">Sitting on the bottom</option>
                    </select>
                  </label>
                </div>
                <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" className="h-5 w-5" checked={t.options.blendWhite} onChange={async (e) => { await api(`/api/templates/${t.id}`, { method: 'PATCH', json: { blendWhite: e.target.checked } }); refresh(); }} />Blend white photo backgrounds into the design</label>
                <label className="flex items-center gap-3 text-[14px]"><input type="checkbox" className="h-5 w-5" disabled={!state.removeBg} checked={Boolean(t.options.removeBg)} onChange={async (e) => { await api(`/api/templates/${t.id}`, { method: 'PATCH', json: { removeBg: e.target.checked } }); refresh(); }} />
                  <span>Cut the product out of its photo background{!state.removeBg && <span className="block text-[12px] text-muted">{state.hosted ? <>Needs a remove.bg key: <a className="underline" href={`${state.hosted.keysUrl}#removebg`}>add it in Your keys</a>.</> : 'Needs REMOVE_BG_API_KEY (remove.bg).'} Each photo is sent once and cached.</span>}</span></label>
                {t.warnings.length > 0 && (
                  <div><p className="label">Template check</p><ul className="list-disc space-y-1 pl-5 text-[13px] text-ink-2">{t.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
                )}
              </div>
              <div>
                <p className="label">Preview with your products</p>
                {state.productCount ? (
                  <div className="grid grid-cols-3 gap-2">
                    {sample.map((pid) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={`${pid}-${state.lastSync?.at}-${JSON.stringify(t.options)}-${t.fonts.filter((f) => f.uploaded).length}`} src={`/api/templates/${t.id}/preview?product=${encodeURIComponent(pid)}&v=${encodeURIComponent(JSON.stringify(t.options))}`} alt="Preview" className="w-full rounded-lg border border-line bg-inset" style={{ aspectRatio: `${t.width}/${t.height}` }} />
                    ))}
                  </div>
                ) : <p className="text-[14px] text-muted">Sync products to see previews.</p>}
                <p className="mt-2 text-[13px] text-muted">{t.rendered} of {state.productCount} products rendered.</p>
              </div>
            </div>
          </Card>
        );
      })}

      {state.templates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary" disabled={Boolean(state.running)} onClick={() => run('render')}>Create images for all products</button>
        </div>
      )}
    </div>
  );
}

function FontRow({ name, uploaded, onDone }: { name: string; uploaded: boolean; onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState('');
  return (
    <li className="flex flex-wrap items-center gap-2 text-[14px]">
      <span className="font-mono text-[13px]">{name}</span>
      {uploaded ? <Pill tone="good">Uploaded</Pill> : <button type="button" className="btn btn-secondary !min-h-[32px] !px-3 !text-[13px]" onClick={() => ref.current?.click()}>Upload .ttf / .otf</button>}
      <input ref={ref} type="file" accept=".ttf,.otf,.woff,.woff2" className="sr-only" onChange={async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const fd = new FormData(); fd.append('file', file); fd.append('name', name);
        try { await api('/api/fonts', { method: 'POST', body: fd }); onDone(); } catch (x) { setErr((x as Error).message); }
      }} />
      {err && <span className="text-bad">{err}</span>}
    </li>
  );
}
