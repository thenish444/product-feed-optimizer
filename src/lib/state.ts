import 'server-only';
import { feedToken, getSettings, listFonts, listProducts, listRenders, listTemplates, publicUrl, recentJobs, runningJob } from './db';
import { healthSummary } from './health';
import { aiConfigured, aiLabel } from './ai';
import { metaPushConfigured } from './publish/meta';
import { googlePushConfigured } from './publish/google';
import { lastSync, removeBgConfigured, textLimits } from './pipeline';
import { passwordSet } from './auth';
import { HOSTED, PORTAL_PUBLIC_URL } from './hosted';

export function appState() {
  const products = listProducts();
  const templates = listTemplates();
  const fonts = listFonts().map((f) => f.name);
  const renders = listRenders();
  const base = publicUrl();
  const token = feedToken();
  return {
    settings: getSettings(),
    lastSync: lastSync(),
    health: healthSummary(products),
    productCount: products.length,
    onSale: products.filter((p) => p.data.sale_price).length,
    templates: templates.map((t) => ({
      id: t.id, name: t.name, width: t.width, height: t.height, options: t.options,
      roles: t.spec.roles, warnings: t.spec.warnings,
      fonts: t.spec.fonts.map((f) => ({ name: f, uploaded: fonts.includes(f) })),
      rendered: renders.filter((r) => r.template_id === t.id).length,
    })),
    textLimits: textLimits(templates),
    ai: { configured: aiConfigured(), label: aiConfigured() ? aiLabel() : '' },
    push: { meta: metaPushConfigured(), google: googlePushConfigured() },
    removeBg: removeBgConfigured(),
    feeds: {
      meta: `${base}/feeds/${token}/meta.xml`,
      google: `${base}/feeds/${token}/google.xml`,
      images: `${base}/feeds/${token}/images.csv`,
    },
    publicUrlSet: HOSTED || Boolean(process.env.PUBLIC_URL),
    passwordSet: HOSTED || passwordSet(),
    hosted: HOSTED ? { keysUrl: `${PORTAL_PUBLIC_URL}/keys`, maxProducts: Number(process.env.HOSTED_MAX_PRODUCTS || 300) } : null,
    jobs: recentJobs(),
    running: runningJob() || null,
  };
}
export type AppState = ReturnType<typeof appState>;
