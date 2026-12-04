import type { Metadata } from 'next';
import './globals.css';
import { BRAND } from '@/lib/brand';
import { HostedBar } from '@/components/HostedBar';

export const metadata: Metadata = {
  title: `${BRAND.appName}: product feeds and catalogue creatives for Meta and Google`,
  description: 'Open-source, self-hosted product feed optimiser. Connect Shopify, WooCommerce, any feed or website, fix feed issues with AI, turn a PSD template into creatives for every product, and publish to Meta and Google Merchant Center.',
  robots: { index: false, follow: false },
  icons: { icon: '/icon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body><HostedBar tool="Feed Optimizer" guide="feed" />{children}</body></html>);
}
