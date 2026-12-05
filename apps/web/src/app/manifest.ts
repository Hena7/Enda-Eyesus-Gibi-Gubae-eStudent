import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
    short_name: 'እንዳ ኢየሱስ eStudent',
    description: 'Academic Course Management System for Enda Eyesus Gibi Gubae',
    start_url: '/am/',
    display: 'standalone',
    background_color: '#F8F6F0',
    theme_color: '#702C36',
    icons: [],
  };
}
