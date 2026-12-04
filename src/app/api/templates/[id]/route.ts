import { deleteTemplate, getTemplate, updateTemplateOptions } from '@/lib/db';
import type { TemplateOptions } from '@/lib/types';
import { withUser } from '@/lib/hosted';

export const PATCH = withUser(async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!getTemplate(id)) return Response.json({ error: 'Not found' }, { status: 404 });
  const b = (await req.json().catch(() => ({}))) as Partial<TemplateOptions>;
  const patch: Partial<TemplateOptions> = {};
  if (b.fit === 'contain' || b.fit === 'cover') patch.fit = b.fit;
  if (b.valign === 'center' || b.valign === 'bottom') patch.valign = b.valign;
  if (typeof b.blendWhite === 'boolean') patch.blendWhite = b.blendWhite;
  if (typeof b.removeBg === 'boolean') patch.removeBg = b.removeBg;
  if (b.primary === true) patch.primary = true;
  updateTemplateOptions(id, patch);
  return Response.json({ ok: true });
});

export const DELETE = withUser(async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  deleteTemplate(id);
  return Response.json({ ok: true });
});
