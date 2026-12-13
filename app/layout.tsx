import type { Metadata, Viewport } from 'next';
import { Barlow_Condensed, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import { OfflineIndicator, PWARegister } from '@/components/PWAControls';
import { withBasePath } from '@/lib/basePath';
import './globals.css';

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0B1120',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'LanPlay Arcade — Serverless 1–10 Player Local Multiplayer',
  description:
    'Host and join 1 to 10 player arcade games over local WiFi or mobile hotspot with zero servers using direct peer-to-peer WebRTC connections.',
  applicationName: 'LanPlay Arcade',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'LanPlay',
  },
  icons: {
    icon: [
      { url: withBasePath('/icon.svg'), type: 'image/svg+xml' },
      { url: withBasePath('/pwa-192x192.png'), sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: withBasePath('/apple-touch-icon.png'), sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'LanPlay Arcade — Serverless 1–10 Player Local Multiplayer',
    description:
      'Host and join 1 to 10 player arcade games over local WiFi or mobile hotspot with zero servers.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LanPlay Arcade — Serverless 1–10 Player Local Multiplayer',
    description:
      'Host and join 1 to 10 player arcade games over local WiFi or mobile hotspot with zero servers.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${barlowCondensed.variable} ${plusJakartaSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#0B1120] text-[#F8FAFC] font-sans antialiased selection:bg-amber-500/30 selection:text-amber-200"
      >
        <PWARegister />
        {children}
        <OfflineIndicator />
      </body>
    </html>
  );
}
