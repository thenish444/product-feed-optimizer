import { saveSettings } from '@/lib/db';
import type { Settings } from '@/lib/types';
import { withUser } from '@/lib/hosted';

const ALLOWED: (keyof Settings)[] = ['source', 'offerOnSale', 'offerDefault', 'minDiscount', 'syncHours', 'autoAi', 'autoPushMeta', 'autoPushGoogle', 'googleImage', 'currencyOverride', 'feedLabel', 'contentLanguage'];

export const POST = withUser(async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<Settings>;
  const patch = Object.fromEntries(Object.entries(body).filter(([k]) => ALLOWED.includes(k as keyof Settings))) as Partial<Settings>;
  if (patch.source && !['shopify', 'woocommerce', 'feed', 'scrape'].includes(patch.source.type)) return Response.json({ error: 'Unknown store type.' }, { status: 400 });
  return Response.json(saveSettings(patch));
});
