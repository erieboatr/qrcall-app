import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PlantHome } from '@/components/plant-home'
import { DEMO_PLANT_ID, getPlant } from '@/lib/plants'
import { plantIconHref, plantShortName } from '@/lib/plant-icons'
import { pageMetadata } from '@/lib/site'

export const instant = false

type PlantRouteProps = {
  params: Promise<{ plant: string }>
}

export async function generateMetadata({ params }: PlantRouteProps): Promise<Metadata> {
  const { plant } = await params
  const record = await getPlant(plant)
  if (!record) {
    return { title: 'Plant not found' }
  }
  return {
    ...pageMetadata({
      title: record.name,
      description: `QRcall service alerts for ${record.name}. Open the live status board or sign technicians up for on-duty SMS alerts.`,
      path: `/${record.id}`,
    }),
    // Home Screen app for this plant: its own name, start page and (if it has one) logo icon.
    manifest: `/${encodeURIComponent(record.id)}/manifest.webmanifest`,
    icons: { apple: [{ url: plantIconHref(record, '180.png'), sizes: '180x180', type: 'image/png' }] },
    appleWebApp: { capable: true, title: plantShortName(record), statusBarStyle: 'default' },
  }
}

export default async function PlantPage({ params }: PlantRouteProps) {
  const { plant } = await params
  const record = await getPlant(plant)
  if (!record) notFound()
  if (record.id !== plant) redirect(`/${record.id}`)

  const logo = record.logo_url || '/logo.png'
  // Only the demo plant offers a ready-made call form, so a prospect can try the
  // operator side. Real plants (like ppi) reach the call form from machine QR codes only.
  const isDemo = record.id === DEMO_PLANT_ID
  const demoCallHref = `/call?plant=${encodeURIComponent(record.id)}&equip=${encodeURIComponent('Demo Boiler #1')}&loc=${encodeURIComponent('Mechanical Room')}`

  return (
    <PlantHome
      id={record.id}
      name={record.name}
      logo={logo}
      demoCallHref={isDemo ? demoCallHref : null}
    />
  )
}
