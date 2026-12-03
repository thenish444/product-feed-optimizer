import fs from 'fs';
import path from 'path';
import archiver from 'archiver';
import { PassThrough, Readable } from 'stream';
import { dirs, listProducts, listRenders, listTemplates } from '@/lib/db';
import { imagesCsv } from '@/lib/feeds';
import { imageMap } from '@/lib/pipeline';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (file === 'images.csv') {
    return new Response(imagesCsv(listProducts(), listTemplates(), imageMap()), { headers: { 'Content-Type': 'text/csv', 'Content-Disposition': 'attachment; filename="product-images.csv"' } });
  }
  if (file === 'images.zip') {
    const templates = new Map(listTemplates().map((t) => [t.id, t.name.replace(/[^\w-]+/g, '_')]));
    const zip = archiver('zip', { zlib: { level: 1 } });
    const out = new PassThrough();
    zip.pipe(out);
    for (const r of listRenders()) {
      const p = path.join(dirs.renders, r.template_id, r.file);
      if (fs.existsSync(p)) zip.file(p, { name: `${templates.get(r.template_id) || r.template_id}/${r.product_id.replace(/[^\w-]+/g, '_')}.jpg` });
    }
    zip.finalize();
    return new Response(Readable.toWeb(out) as ReadableStream, { headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="catalogue-images.zip"' } });
  }
  return new Response('Not found', { status: 404 });
}
