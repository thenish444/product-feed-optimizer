import 'server-only';
import type { Overrides, ProductRow } from './types';
import { env } from './hosted';

/**
 * Bring-your-own LLM for feed copy. Env: AI_PROVIDER (gemini | openai | anthropic), AI_API_KEY, optional AI_MODEL.
 */
const KEY_FOR: Record<string, string> = { gemini: 'GEMINI_API_KEY', openai: 'OPENAI_API_KEY', anthropic: 'ANTHROPIC_API_KEY' };
/** AI_PROVIDER + AI_API_KEY, or else the first of GEMINI_API_KEY / OPENAI_API_KEY / ANTHROPIC_API_KEY that is set. */
const provider = () => (env('AI_PROVIDER') || (env('AI_API_KEY') ? 'gemini' : Object.keys(KEY_FOR).find((p) => env(KEY_FOR[p])) || 'gemini')).toLowerCase();
const apiKey = () => env('AI_API_KEY') || env(KEY_FOR[provider()] || '');
export const aiConfigured = () => Boolean(apiKey());
const model = () => env('AI_MODEL') || ({ gemini: 'gemini-2.5-flash', openai: 'gpt-5-mini', anthropic: 'claude-haiku-5-5' } as Record<string, string>)[provider()] || 'gemini-2.5-flash';
export const aiLabel = () => `${provider()} · ${model()}`;

async function complete(system: string, user: string): Promise<string> {
  const key = apiKey();
  const p = provider();
  let res: Response;
  if (p === 'openai') {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model(), response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(`OpenAI: ${j.error?.message || res.status}`);
    return j.choices?.[0]?.message?.content || '';
  }
  if (p === 'anthropic') {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: model(), max_tokens: 8000, system, messages: [{ role: 'user', content: user }] }),
    });
    const j = await res.json();
    if (!res.ok) throw new Error(`Anthropic: ${j.error?.message || res.status}`);
    return (j.content || []).map((c: { text?: string }) => c.text || '').join('');
  }
  res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model()}:generateContent`, {
    method: 'POST', headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.4 } }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Gemini: ${j.error?.message || res.status}`);
  return (j.candidates?.[0]?.content?.parts || []).map((x: { text?: string }) => x.text || '').join('');
}

export function parseJsonLoose(text: string): unknown {
  const t = text.replace(/```(?:json)?/g, '').trim();
  try { return JSON.parse(t); } catch { /* fall through */ }
  const s = t.indexOf('{'), e = t.lastIndexOf('}');
  if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1));
  throw new Error('The AI reply was not valid JSON.');
}

const SYSTEM = `You write product feed copy for Google Shopping and Meta catalogue ads.
Rules:
- seo_title: up to 150 characters. Pattern: Brand + product type + key attributes (gender, material, colour, size, pack size). Front-load the words shoppers search. No promotional text (no "sale", "free shipping", "% off", "best"), no ALL CAPS, no emojis.
- short_title: what fits on an ad image. At most {short} characters. Natural, readable, no brand unless it's part of the name.
- short_description: one benefit-led line, at most {desc} characters, for the ad image. Concrete, no hype words like "amazing" or "premium quality", no claims you can't see in the data.
- color, gender (male | female | unisex), material: only if stated or obvious from the data, otherwise empty string.
- google_product_category: the full Google taxonomy path in English (e.g. "Apparel & Accessories > Shoes"), or empty string if unsure.
- Never invent specifications, prices, discounts or certifications.
Return JSON: {"items":[{"id": "...", "seo_title": "...", "short_title": "...", "short_description": "...", "color": "", "gender": "", "material": "", "google_product_category": ""}]}`;

export async function enrichBatch(rows: ProductRow[], limits: { short: number; desc: number }): Promise<Record<string, Overrides>> {
  const input = rows.map((r) => ({
    id: r.id, title: r.data.title, brand: r.data.brand, product_type: r.data.product_type,
    description: (r.data.description || '').slice(0, 600), color: r.data.color, size: r.data.size, gender: r.data.gender, material: r.data.material,
  }));
  const text = await complete(SYSTEM.replace('{short}', String(limits.short)).replace('{desc}', String(limits.desc)), `Products:\n${JSON.stringify(input)}`);
  const j = parseJsonLoose(text) as { items?: Record<string, string>[] };
  const out: Record<string, Overrides> = {};
  for (const it of j.items || []) {
    if (!it.id) continue;
    const clip = (s: string | undefined, n: number) => (s || '').trim().slice(0, n);
    out[String(it.id)] = {
      seo_title: clip(it.seo_title, 150) || undefined,
      short_title: clip(it.short_title, limits.short + 10) || undefined,
      short_description: clip(it.short_description, limits.desc + 20) || undefined,
      color: clip(it.color, 40) || undefined,
      gender: /^(male|female|unisex)$/i.test(it.gender || '') ? it.gender.toLowerCase() : undefined,
      material: clip(it.material, 60) || undefined,
      google_product_category: clip(it.google_product_category, 200) || undefined,
    };
  }
  return out;
}
