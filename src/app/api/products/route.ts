import { getSettings, listProducts, listTemplates } from '@/lib/db';
import { checkProduct } from '@/lib/health';
import { effective, offerFor, shortDescription, shortTitle } from '@/lib/product';
import { imageMap } from '@/lib/pipeline';
import { withUser } from '@/lib/hosted';

export const dynamic = 'force-dynamic';

export const GET = withUser(async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').toLowerCase();
  const issue = url.searchParams.get('issue') || '';
  const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
  const size = Math.min(200, Number(url.searchParams.get('size')) || 50);
  const s = getSettings();
  const images = imageMap();
  const tpl = listTemplates();
  const primary = tpl.find((t) => t.options.primary) || tpl[0];
  let rows = listProducts().map((r) => ({ r, issues: checkProduct(r) }));
  if (q) rows = rows.filter(({ r }) => `${r.id} ${r.data.title} ${r.data.brand || ''} ${r.data.product_type || ''}`.toLowerCase().includes(q));
  if (issue === 'any') rows = rows.filter(({ issues }) => issues.some((i) => i.level !== 'tip'));
  else if (issue) rows = rows.filter(({ issues }) => issues.some((i) => i.code === issue));
  const total = rows.length;
  const items = rows.slice((page - 1) * size, page * size).map(({ r, issues }) => {
    const e = effective(r);
    return {
      id: r.id, title: r.data.title, seo_title: e.seo_title, short_title: shortTitle(r), short_description: shortDescription(r),
      offer: offerFor(r, s), overrides: r.overrides, image: r.data.image_link, link: r.data.link,
      price: r.data.price, sale_price: r.data.sale_price, currency: s.currencyOverride || r.data.currency, availability: r.data.availability,
      brand: r.data.brand, issues, creative: primary ? images.get(r.id)?.get(primary.id) : undefined,
    };
  });
  return Response.json({ total, page, size, items });
});
