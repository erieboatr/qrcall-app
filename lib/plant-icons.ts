import type { MetadataRoute } from 'next'
import type { PlantRecord } from '@/lib/plants'
import { DEFAULT_DESCRIPTION } from '@/lib/site'

/**
 * Per-plant Home Screen app: name, icons and start page for one plant.
 *
 * A plant that has uploaded a logo gets that logo (padded onto a white square) as its
 * phone icon. A plant with no logo gets the normal QRcall icons.
 */

/** Icon files a plant can serve at /<plant>/icon/<file>. `fraction` = how much of the square the logo fills. */
export const PLANT_ICON_FILES = {
  '180.png': { size: 180, fraction: 0.88, fallback: '/apple-touch-icon.png' },
  '192.png': { size: 192, fraction: 0.88, fallback: '/icons/icon-192.png' },
  '512.png': { size: 512, fraction: 0.88, fallback: '/icons/icon-512.png' },
  // Android may crop a maskable icon to a circle, so keep the logo inside the middle 60%.
  'maskable-512.png': { size: 512, fraction: 0.6, fallback: '/icons/icon-maskable-512.png' },
} as const

export type PlantIconFile = keyof typeof PLANT_ICON_FILES

export function isPlantIconFile(value: string): value is PlantIconFile {
  return Object.prototype.hasOwnProperty.call(PLANT_ICON_FILES, value)
}

export const MAX_LOGO_BYTES = 2 * 1024 * 1024
export const MIN_LOGO_SIDE = 64
export const MAX_LOGO_SIDE = 6000

export type ImageInfo = { type: 'png' | 'jpeg'; width: number; height: number }

/** Reads the real type and size from the file's own bytes (not from its name). PNG and JPEG only. */
export function imageInfo(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (
    bytes.length > 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { type: 'png', width: view.getUint32(16), height: view.getUint32(20) }
  }
  if (bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) {
        offset += 1
        continue
      }
      const marker = bytes[offset + 1]
      if (marker === 0xff) {
        offset += 1
        continue
      }
      // Markers with no length: standalone (D0-D7, 01, D8, D9).
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        offset += 2
        continue
      }
      const length = view.getUint16(offset + 2)
      const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isFrame) {
        return { type: 'jpeg', height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) }
      }
      offset += 2 + length
    }
  }
  return null
}

/** Why an uploaded logo is not acceptable, or null if it is fine. */
export function logoProblem(bytes: Uint8Array): string | null {
  if (bytes.length === 0) return 'Choose a PNG or JPG picture first.'
  if (bytes.length > MAX_LOGO_BYTES) return 'That picture is bigger than 2 MB. Choose a smaller one.'
  const info = imageInfo(bytes)
  if (!info) return 'Use a PNG or JPG picture. Other file types are not accepted.'
  if (Math.min(info.width, info.height) < MIN_LOGO_SIDE) {
    return `That picture is too small. Use one at least ${MIN_LOGO_SIDE} pixels wide and tall.`
  }
  if (Math.max(info.width, info.height) > MAX_LOGO_SIDE) {
    return `That picture is too large. Use one no bigger than ${MAX_LOGO_SIDE} pixels.`
  }
  return null
}

/** Largest width/height that fits inside a square box without changing the picture's shape. */
export function fitInside(width: number, height: number, box: number): { width: number; height: number } {
  const scale = Math.min(box / width, box / height)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/**
 * Where to fetch a plant's logo from, or null if it is not an address we trust.
 * Trusted: a path on our own site (like /ppi-logo.png) or an https address on our Supabase host.
 */
export function logoSourceUrl(logoUrl: string | null, origin: string, supabaseUrl?: string | null): URL | null {
  if (!logoUrl) return null
  const value = logoUrl.trim()
  if (value.startsWith('/') && !value.startsWith('//')) return new URL(value, origin)
  try {
    const url = new URL(value)
    const trusted = supabaseUrl ? new URL(supabaseUrl).host : null
    if (url.protocol === 'https:' && trusted && url.host === trusted) return url
    if (url.protocol === 'http:' && trusted && url.host === trusted && url.hostname === 'localhost') return url
  } catch {
    // not an address
  }
  return null
}

/** Short text that changes whenever the logo address changes, so phones fetch the new icon. */
export function logoVersion(logoUrl: string | null): string {
  let hash = 5381
  for (const char of logoUrl ?? '') hash = ((hash * 33) ^ char.charCodeAt(0)) >>> 0
  return hash.toString(16).padStart(8, '0')
}

/**
 * The label under the Home Screen icon (about 12 characters fit).
 * "QRcall" stays "QRcall". "Produce Packaging Inc." becomes the plant id, "PPI", because the
 * full name is far too long. A long name with a long id keeps the first whole words that fit in 12 characters.
 */
export function plantShortName(plant: Pick<PlantRecord, 'id' | 'name'>): string {
  const name = plant.name.replace(/[,]?\s+(inc|llc|co|corp|ltd)\.?$/i, '').trim()
  if (name.length <= 12) return name || 'QRcall'
  if (plant.id.length <= 6) return plant.id.toUpperCase()
  // Keep whole words that fit; if even the first word is too long, cut it.
  let short = ''
  for (const word of name.split(/\s+/)) {
    const next = short ? `${short} ${word}` : word
    if (next.length > 12) break
    short = next
  }
  return short || name.slice(0, 12)
}

/** Address of one of a plant's icons: the plant's own logo if it has one, otherwise the QRcall icon. */
export function plantIconHref(plant: Pick<PlantRecord, 'id' | 'logo_url'>, file: PlantIconFile): string {
  if (!plant.logo_url) return PLANT_ICON_FILES[file].fallback
  return `/${encodeURIComponent(plant.id)}/icon/${file}?v=${logoVersion(plant.logo_url)}`
}

export function plantManifest(plant: PlantRecord): MetadataRoute.Manifest {
  const home = `/${encodeURIComponent(plant.id)}`
  return {
    // A stable, different id for each plant, so a phone treats each plant's app as its own app.
    id: home,
    name: plant.name || 'QRcall',
    short_name: plantShortName(plant),
    description: DEFAULT_DESCRIPTION,
    start_url: home,
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    lang: 'en',
    categories: ['business', 'productivity'],
    icons: [
      { src: plantIconHref(plant, '192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: plantIconHref(plant, '512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: plantIconHref(plant, 'maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Live Status Board',
        short_name: 'Board',
        url: `/board?plant=${encodeURIComponent(plant.id)}`,
        icons: [{ src: plantIconHref(plant, '192.png'), sizes: '192x192', type: 'image/png' }],
      },
    ],
  }
}
