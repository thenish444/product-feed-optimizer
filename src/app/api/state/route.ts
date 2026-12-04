import { appState } from '@/lib/state';
import { withUser } from '@/lib/hosted';
export const dynamic = 'force-dynamic';
export const GET = withUser(async function GET(_req: Request) {
  return Response.json(appState(), { headers: { 'Cache-Control': 'no-store' } });
});
