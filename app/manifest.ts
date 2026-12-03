import type { MetadataRoute } from 'next'
import { DEFAULT_DESCRIPTION } from '@/lib/site'

/**
 * Web app manifest: lets techs and supervisors put QRcall on their Home Screen.
 *
 * start_url is "/" on purpose. A manifest has one start page for everybody, so it
 * cannot be "my plant". Plant apps use /[plant]/manifest.webmanifest instead, with
 * start_url set to that plant's home. On iPhone, Add to Home Screen often opens the
 * page the person was on; the status board has a Home button because standalone
 * mode has no browser back button. On Android and desktop Chrome the icon opens
 * start_url, and those systems usually also have a Back control.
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
