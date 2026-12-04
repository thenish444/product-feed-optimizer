import fs from 'fs';
import path from 'path';
import { dirs } from '@/lib/db';
import { withUser } from '@/lib/hosted';

/** Public generated images. File names change when the image changes, so they can be cached for a long time. */
export const GET = withUser(async function GET(_req: Request, ctx: { params: Promise<{ template: string; file: string }> }) {
  const { template, file } = await ctx.params;
  if (!/^[a-f0-9]{6,20}$/i.test(template) || !/^[\w.-]+\.jpg$/i.test(file)) return new Response('Not found', { status: 404 });
  const p = path.join(dirs.renders, template, file);
  if (!p.startsWith(dirs.renders) || !fs.existsSync(p)) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(fs.readFileSync(p)), {
    headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Robots-Tag': 'noindex' },
  });
});
