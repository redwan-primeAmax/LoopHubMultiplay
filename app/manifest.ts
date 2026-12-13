import type { MetadataRoute } from 'next';
import { BASE_PATH, withBasePath } from '@/lib/basePath';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  const rootUrl = BASE_PATH ? `${BASE_PATH}/` : '/';

  return {
    id: rootUrl,
    name: 'LanPlay Arcade',
    short_name: 'LanPlay',
    description:
      'Offline-ready 1–10 player local WiFi and hotspot 3D multiplayer arcade games.',
    start_url: rootUrl,
    scope: rootUrl,
    display: 'standalone',
    orientation: 'any',
    background_color: '#0B1120',
    theme_color: '#0B1120',
    categories: ['games', 'entertainment'],
    icons: [
      {
        src: withBasePath('/pwa-192x192.png'),
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: withBasePath('/pwa-512x512.png'),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: withBasePath('/pwa-maskable-512x512.png'),
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
