import { getProduct, setOverrides } from '@/lib/db';
import type { Overrides } from '@/lib/types';
import { withUser } from '@/lib/hosted';

const FIELDS: (keyof Overrides)[] = ['seo_title', 'short_title', 'short_description', 'offer', 'color', 'gender', 'material', 'google_product_category', 'exclude'];

export const PATCH = withUser(async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const p = getProduct(decodeURIComponent(id));
  if (!p) return Response.json({ error: 'Not found' }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const f of FIELDS) if (f in body) patch[f] = f === 'exclude' ? Boolean(body[f]) || undefined : String(body[f] ?? '').slice(0, 5000);
  // Remember which fields a person edited so AI runs don't overwrite them.
  const manual = new Set<string>(((p.overrides as Record<string, unknown>).__manual as string[]) || []);
  for (const f of Object.keys(patch)) if (f !== 'exclude') (patch[f] ? manual.add(f) : manual.delete(f));
  setOverrides(p.id, { ...patch, __manual: [...manual] } as Overrides);
  return Response.json({ ok: true });
});
