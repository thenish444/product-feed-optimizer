import { getProduct, getTemplate, listProducts } from '@/lib/db';
import { loadFonts, renderOne } from '@/lib/pipeline';
import { dirs } from '@/lib/db';
import fs from 'fs';
import path from 'path';
import { withUser } from '@/lib/hosted';

export const dynamic = 'force-dynamic';

/** Render (or reuse) one product on a template and return the JPEG. */
export const GET = withUser(async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = getTemplate(id);
  if (!t) return new Response('Not found', { status: 404 });
  const pid = new URL(req.url).searchParams.get('product');
  const row = pid ? getProduct(pid) : listProducts().find((p) => p.data.image_link);
  if (!row) return new Response('No products yet', { status: 404 });
  loadFonts();
  try {
    const file = await renderOne(row, t);
    if (!file) return new Response('No image', { status: 404 });
    return new Response(new Uint8Array(fs.readFileSync(path.join(dirs.renders, t.id, file))), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  } catch (e) {
    return new Response(`Render failed: ${(e as Error).message}`, { status: 500 });
  }
});
