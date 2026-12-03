import App from '@/components/App';
import { appState } from '@/lib/state';

export const dynamic = 'force-dynamic';

export default function Home() {
  return <App initial={appState()} />;
}
