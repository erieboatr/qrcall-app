import { getPlant } from '@/lib/plants'
import { plantManifest } from '@/lib/plant-icons'

/** Home Screen app details for one plant: /ppi/manifest.webmanifest */
export async function GET(_request: Request, ctx: { params: Promise<{ plant: string }> }) {
  const { plant } = await ctx.params
  const record = await getPlant(decodeURIComponent(plant))
  if (!record) return new Response('Plant not found', { status: 404 })
  return new Response(JSON.stringify(plantManifest(record)), {
    headers: {
      'content-type': 'application/manifest+json',
      'cache-control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=300',
    },
  })
}
