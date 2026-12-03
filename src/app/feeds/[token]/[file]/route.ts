import { feedToken, getSettings, listProducts, listTemplates } from '@/lib/db';
import { googleFeed, imagesCsv, metaFeed } from '@/lib/feeds';
import { imageMap } from '@/lib/pipeline';
import { safeEqual } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/** Public feed URLs for Meta Commerce Manager and Google Merchant Center scheduled fetches. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string; file: string }> }) {
  const { token, file } = await ctx.params;
  if (!safeEqual(token, feedToken())) return new Response('Not found', { status: 404 });
  const s = getSettings();
  const rows = listProducts();
  const store = s.source?.url || 'Store';
  const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (file === 'meta.xml') return new Response(metaFeed(rows, s, listTemplates(), imageMap(), store), { headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8' } });
  if (file === 'google.xml') return new Response(googleFeed(rows, s, imageMap(), store), { headers: { ...headers, 'Content-Type': 'application/xml; charset=utf-8' } });
  if (file === 'images.csv') return new Response(imagesCsv(rows, listTemplates(), imageMap()), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
  return new Response('Not found', { status: 404 });
}
