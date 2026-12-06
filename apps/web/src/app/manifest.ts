import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/am/',
    name: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
    short_name: 'እንዳ ኢየሱስ eStudent',
    description: 'Bilingual Course Management System for Enda Eyesus Gibi Gubae',
    start_url: '/am/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#F8F6F0',
    theme_color: '#702C36',
    icons: [
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
