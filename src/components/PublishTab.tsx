'use client';
import type { Ctx } from './App';
import { api, Card, Copy, Notice, Pill, Toggle } from './ui';

export default function PublishTab({ state, refresh, run }: Ctx) {
  const s = state.settings;
  const set = async (patch: Record<string, unknown>) => { await api('/api/settings', { method: 'POST', json: patch }); await refresh(); };

  if (state.hosted) return <HostedPublish state={state} />;

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Meta catalogue" actions={state.push.meta ? <Pill tone="good">API connected</Pill> : <Pill>Feed link</Pill>}>
          <p className="mb-2 text-[14px] text-ink-2">Your template images are the main product images, so catalogue ads (Advantage+ catalogue) show them.</p>
          <Copy value={state.feeds.meta} />
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px] text-ink-2">
            <li>Commerce Manager → your catalogue → Data sources → Add items → Data feed.</li>
            <li>Choose “Use a URL”, paste the link above, and set a scheduled update (hourly or daily).</li>
          </ol>
          {state.push.meta ? (
            <div className="mt-4 space-y-2">
              <button type="button" className="btn btn-primary" disabled={Boolean(state.running)} onClick={() => run('push-meta')}>Push to Meta now</button>
              <Toggle checked={s.autoPushMeta} onChange={(v) => set({ autoPushMeta: v })} label="Push changes automatically after each sync" />
            </div>
          ) : <p className="mt-3 text-[13px] text-muted">For instant updates, add <code>META_ACCESS_TOKEN</code> and <code>META_CATALOG_ID</code> to push through the Catalog Batch API.</p>}
        </Card>

        <Card title="Google Merchant Center" actions={state.push.google ? <Pill tone="good">API connected</Pill> : <Pill>Feed link</Pill>}>
          <p className="mb-2 text-[14px] text-ink-2">Optimised titles and data, with the clean product photo as the image.</p>
          <Copy value={state.feeds.google} />
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[14px] text-ink-2">
            <li>Merchant Center → Products → Data sources → Add product source → Add products from a file.</li>
            <li>Choose “Enter a link to your file”, paste the link above and set a daily fetch.</li>
          </ol>
          <label className="mt-4 block text-[14px]"><span className="label">Image sent to Google</span>
            <select className="input" value={s.googleImage} onChange={(e) => set({ googleImage: e.target.value })}>
              <option value="original">Original product photo (recommended)</option>
              {state.templates.map((t) => <option key={t.id} value={t.id}>Template: {t.name}</option>)}
            </select>
          </label>
          {s.googleImage !== 'original' && <div className="mt-2"><Notice tone="warn">Google disapproves main images with promotional text, logos or overlays. Use template images for Google only if your template is a plain, overlay-free background.</Notice></div>}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-[14px]"><span className="label">Country (feed label)</span><input className="input" maxLength={20} defaultValue={s.feedLabel} onBlur={(e) => set({ feedLabel: e.target.value.trim().toUpperCase() || 'IN' })} /></label>
            <label className="text-[14px]"><span className="label">Language</span><input className="input" maxLength={5} defaultValue={s.contentLanguage} onBlur={(e) => set({ contentLanguage: e.target.value.trim().toLowerCase() || 'en' })} /></label>
          </div>
          {state.push.google ? (
            <div className="mt-4 space-y-2">
              <button type="button" className="btn btn-primary" disabled={Boolean(state.running)} onClick={() => run('push-google')}>Push to Google now</button>
              <Toggle checked={s.autoPushGoogle} onChange={(v) => set({ autoPushGoogle: v })} label="Push changes automatically after each sync" />
            </div>
          ) : <p className="mt-3 text-[13px] text-muted">For API pushes, add the <code>GOOGLE_MERCHANT_*</code> settings (see README).</p>}
        </Card>
      </div>

      <Card title="Everything else">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="label">All image links (CSV)</p>
            <Copy value={state.feeds.images} />
            <p className="mt-2 text-[13px] text-muted">One row per product with every template image URL, for bulk ad uploads, other catalogue tools or Google Ads asset groups.</p>
          </div>
          <div>
            <p className="label">Automation</p>
            <Toggle checked={s.autoAi} onChange={(v) => set({ autoAi: v })} label="Write AI copy for new and changed products on each sync" hint={state.ai.configured ? undefined : 'Needs AI_API_KEY'} />
            <button type="button" className="btn btn-secondary mt-2" disabled={Boolean(state.running)} onClick={() => run('full')}>Run everything now</button>
          </div>
        </div>
      </Card>

      <Card title="Recent activity">
        <ul className="divide-y divide-line text-[14px]">
          {state.jobs.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
          {state.jobs.map((j) => (
            <li key={j.id} className="flex flex-wrap items-baseline gap-3 py-2">
              <span className="w-36 shrink-0 font-mono text-[12px] text-muted">{new Date(j.started_at).toLocaleString()}</span>
              <Pill tone={j.status === 'done' ? 'good' : j.status === 'error' ? 'bad' : 'signal'}>{j.kind}</Pill>
              <span className="min-w-0 flex-1 text-ink-2">{j.message}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Hosted test server: no public feed links or API pushes, so everything is offered as downloads. */
function HostedPublish({ state }: Pick<Ctx, 'state'>) {
  const rendered = state.templates.reduce((a, t) => a + t.rendered, 0);
  return (
    <div className="space-y-5">
      <Notice>Publishing to Meta and Google Merchant Center is turned off on this hosted test server, and feed links aren&apos;t public. Download the files below and upload them yourself, or <a className="font-semibold underline" href="https://github.com/thenish444/product-feed-optimizer">self-host the tool</a> to publish automatically.</Notice>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card title="Images">
          <p className="text-[14px] text-ink-2">{rendered ? `${rendered} template images ready.` : 'Render a template in Creatives first.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="btn btn-primary" href="/api/download/images.zip" aria-disabled={!rendered}>Download all images (ZIP)</a>
            <a className="btn btn-secondary" href="/api/download/images.csv">Image list (CSV)</a>
          </div>
          <p className="mt-3 text-[13px] text-muted">Upload the images to your own storage or CDN if you want to use them in a catalogue feed; the links in these files only open for you while signed in here.</p>
        </Card>
        <Card title="Feed files">
          <p className="text-[14px] text-ink-2">Your products with the improved titles and descriptions, in each platform&apos;s format.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="btn btn-secondary" href="/api/download/meta.xml">Meta feed (XML)</a>
            <a className="btn btn-secondary" href="/api/download/google.xml">Google feed (XML)</a>
          </div>
          <ol className="mt-3 list-decimal space-y-1 pl-5 text-[13px] text-muted">
            <li>Meta: Commerce Manager → catalogue → Data sources → Add items → Data feed → Upload a file.</li>
            <li>Google: Merchant Center → Products → Data sources → Add products from a file → Upload a file.</li>
          </ol>
        </Card>
      </div>
      <Card title="Recent activity">
        <ul className="divide-y divide-line text-[14px]">
          {state.jobs.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
          {state.jobs.map((j) => (
            <li key={j.id} className="flex flex-wrap items-baseline gap-3 py-2">
              <span className="w-36 shrink-0 font-mono text-[12px] text-muted">{new Date(j.started_at).toLocaleString()}</span>
              <Pill tone={j.status === 'done' ? 'good' : j.status === 'error' ? 'bad' : 'signal'}>{j.kind}</Pill>
              <span className="min-w-0 flex-1 text-ink-2">{j.message}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
