import type { MetadataRoute } from 'next'
import { DEFAULT_DESCRIPTION } from '@/lib/site'

/**
 * Web app manifest: lets techs and supervisors put QRcall on their Home Screen.
 *
 * start_url is "/" on purpose. A manifest has one start page for everybody, so it
 * cannot be "my plant". On iPhone the Home Screen icon opens the exact page the
 * person was on when they tapped Add to Home Screen (open your plant's board
 * first). On Android the icon opens start_url.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'QRcall',
    short_name: 'QRcall',
    description: DEFAULT_DESCRIPTION,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    lang: 'en',
    categories: ['business', 'productivity'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
