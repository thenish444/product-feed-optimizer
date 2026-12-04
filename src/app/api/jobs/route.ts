import { aiEnrich, BusyError, fullRun, publish, renderAll, runJob, syncNow } from '@/lib/pipeline';
import { withUser } from '@/lib/hosted';

const KINDS: Record<string, (job: number) => Promise<string>> = {
  sync: (j) => syncNow(j),
  ai: (j) => aiEnrich(true, j),
  'ai-all': (j) => aiEnrich(false, j),
  render: (j) => renderAll(j),
  'render-force': (j) => renderAll(j, true),
  'push-meta': (j) => publish('meta', j),
  'push-google': (j) => publish('google', j),
  full: (j) => fullRun(j),
};

export const POST = withUser(async function POST(req: Request) {
  const { kind } = (await req.json().catch(() => ({}))) as { kind?: string };
  const fn = kind && KINDS[kind];
  if (!fn) return Response.json({ error: 'Unknown task.' }, { status: 400 });
  try { return Response.json({ id: runJob(kind!, fn) }); }
  catch (e) { return Response.json({ error: (e as Error).message }, { status: e instanceof BusyError ? 409 : 500 }); }
});
