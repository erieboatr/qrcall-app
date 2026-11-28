import { getPlant } from '@/lib/plants'
import { renderPlantIcon } from '@/lib/plant-icon-render'
import { isPlantIconFile, logoSourceUrl, PLANT_ICON_FILES } from '@/lib/plant-icons'

const MAX_FETCH_BYTES = 5 * 1024 * 1024

function qrcallIconRedirect(request: Request, path: string) {
  // Plant has no usable logo: show the normal QRcall icon instead.
  return new Response(null, {
    status: 307,
    headers: { location: new URL(path, request.url).toString(), 'cache-control': 'public, max-age=0, s-maxage=60' },
  })
}

/**
 * A plant's Home Screen icon: /ppi/icon/192.png, 512.png, 180.png or maskable-512.png.
 * The plant's logo, centered on a white square. No logo (or a bad one): the QRcall icon.
 */
export async function GET(request: Request, ctx: { params: Promise<{ plant: string; file: string }> }) {
  const { plant, file } = await ctx.params
  if (!isPlantIconFile(file)) return new Response('Not found', { status: 404 })
  const record = await getPlant(decodeURIComponent(plant))
  if (!record) return new Response('Plant not found', { status: 404 })

  const fallback = PLANT_ICON_FILES[file].fallback
  const source = logoSourceUrl(record.logo_url, new URL(request.url).origin, process.env.NEXT_PUBLIC_SUPABASE_URL)
  if (!source) return qrcallIconRedirect(request, fallback)

  try {
    const logoResponse = await fetch(source, { signal: AbortSignal.timeout(5000) })
    if (!logoResponse.ok) return qrcallIconRedirect(request, fallback)
    const bytes = new Uint8Array(await logoResponse.arrayBuffer())
    if (bytes.length === 0 || bytes.length > MAX_FETCH_BYTES) return qrcallIconRedirect(request, fallback)
    const image = renderPlantIcon(bytes, file)
    if (!image) return qrcallIconRedirect(request, fallback)
    // The ?v= in the icon address changes whenever the logo changes, so it can be cached for a long time.
    const versioned = new URL(request.url).searchParams.has('v')
    return new Response(image.body, {
      headers: {
        'content-type': 'image/png',
        'cache-control': versioned
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600',
      },
    })
  } catch {
    return qrcallIconRedirect(request, fallback)
  }
}
