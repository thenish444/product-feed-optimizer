import fs from 'fs';
import path from 'path';
import { dirs, saveFont } from '@/lib/db';

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  const name = String(form?.get('name') || '').trim();
  if (!(file instanceof File) || !name) return Response.json({ error: 'Choose a font file.' }, { status: 400 });
  if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) return Response.json({ error: 'Use a .ttf, .otf or .woff2 font file.' }, { status: 400 });
  if (file.size > 20 * 1024 * 1024) return Response.json({ error: 'Font file is too large.' }, { status: 400 });
  const safe = `${name.replace(/[^a-z0-9_-]/gi, '_')}${path.extname(file.name).toLowerCase()}`;
  fs.writeFileSync(path.join(dirs.fonts, safe), Buffer.from(await file.arrayBuffer()));
  saveFont(name, safe);
  return Response.json({ ok: true });
}
