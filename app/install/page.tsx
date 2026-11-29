import type { Metadata } from 'next'
import { InstallGuide } from '@/components/install-guide'
import { MarketingShell } from '@/components/marketing-shell'
import { getPlant, type PlantRecord } from '@/lib/plants'
import { plantIconHref, plantShortName } from '@/lib/plant-icons'
import { pageMetadata } from '@/lib/site'

export const instant = false

type InstallPageProps = {
  searchParams: Promise<{ plant?: string | string[] }>
}

/** The plant named in ?plant=, if it is a real plant. Anything else gives the plain QRcall page. */
async function plantFromQuery(searchParams: InstallPageProps['searchParams']): Promise<PlantRecord | null> {
  const { plant } = await searchParams
  const slug = Array.isArray(plant) ? plant[0] : plant
  if (!slug || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(slug)) return null
  try {
    return await getPlant(slug)
  } catch {
    return null
  }
}

export async function generateMetadata({ searchParams }: InstallPageProps): Promise<Metadata> {
  const plant = await plantFromQuery(searchParams)
  const base = pageMetadata({
    title: 'Put QRcall on your phone',
    description:
      'Add QRcall to your phone’s Home Screen in a few taps. For technicians and supervisors, on iPhone and Android.',
    path: '/install',
  })
  if (!plant) return base
  // With ?plant=ppi, the Android Install button installs that plant's app.
  return {
    ...base,
    manifest: `/${encodeURIComponent(plant.id)}/manifest.webmanifest`,
    icons: { apple: [{ url: plantIconHref(plant, '180.png'), sizes: '180x180', type: 'image/png' }] },
    appleWebApp: { capable: true, title: plantShortName(plant), statusBarStyle: 'default' },
  }
}

export default async function InstallPage({ searchParams }: InstallPageProps) {
  const plant = await plantFromQuery(searchParams)
  const plantHref = plant ? `/${encodeURIComponent(plant.id)}` : null

  return (
    <MarketingShell>
      <InstallGuide plantName={plant?.name ?? null} plantHref={plantHref} />
    </MarketingShell>
  )
}
