import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import { dirs, insertTemplate } from '@/lib/db';
import { parsePsd } from '@/lib/template/parse';
import { checkQuota, HostedError, withUser } from '@/lib/hosted';

export const POST = withUser(async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof File)) return Response.json({ error: 'Choose a .psd file.' }, { status: 400 });
  if (!/\.psd$/i.test(file.name)) return Response.json({ error: 'Only Photoshop .psd files are supported.' }, { status: 400 });
  if (file.size > 300 * 1024 * 1024) return Response.json({ error: 'PSD is over 300 MB. Delete unused layers and save again.' }, { status: 400 });
  try { await checkQuota(file.size); } catch (e) { if (e instanceof HostedError) return Response.json({ error: e.message }, { status: e.status }); throw e; }
  const id = crypto.randomBytes(5).toString('hex');
  const dir = path.join(dirs.templates, id);
  try {
    const buf = Buffer.from(await file.arrayBuffer());
    const spec = parsePsd(buf, dir);
    const name = String(form?.get('name') || file.name.replace(/\.psd$/i, '')).slice(0, 60);
    insertTemplate(id, name, spec);
    return Response.json({ id, spec: { width: spec.width, height: spec.height, roles: spec.roles, warnings: spec.warnings, fonts: spec.fonts } });
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    return Response.json({ error: `Couldn't read this PSD: ${(e as Error).message}` }, { status: 400 });
  }
});
