import { appState } from '@/lib/state';
export const dynamic = 'force-dynamic';
export async function GET() {
  return Response.json(appState(), { headers: { 'Cache-Control': 'no-store' } });
}
