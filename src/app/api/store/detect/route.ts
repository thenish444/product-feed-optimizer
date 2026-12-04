import { detect } from '@/lib/sources';
import { withUser } from '@/lib/hosted';
export const POST = withUser(async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url || url.length > 500) return Response.json({ error: 'Paste your store or feed URL.' }, { status: 400 });
  try { return Response.json(await detect(url)); }
  catch (e) { return Response.json({ error: `Couldn't reach that URL: ${(e as Error).message}` }, { status: 400 }); }
});
