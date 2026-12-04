import App from '@/components/App';
import { appState } from '@/lib/state';
import { asPageUser } from '@/lib/hosted';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const initial = await asPageUser(() => appState());
  return <App initial={initial} />;
}
