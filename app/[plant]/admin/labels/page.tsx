import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { QrLabelPrinter } from '@/components/qr-label-printer'
import { buildLabelItems, labelFormat } from '@/lib/labels'
import { canPrintLabels, listEquipment } from '@/lib/labels-deps'
import { getPlant } from '@/lib/plants'

export const instant = false

type Props = {
  params: Promise<{ plant: string }>
  searchParams: Promise<{ format?: string | string[] }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plant } = await params
  const record = await getPlant(plant)
  return {
    title: record ? `Print QR labels · ${record.name}` : 'Plant not found',
    robots: { index: false, follow: false },
  }
}

/** /<plant>/admin/labels: printable equipment QR codes (letter sheet, Zebra 3x2 / 4x6, full page). */
export default async function PlantLabelsPage({ params, searchParams }: Props) {
  const { plant } = await params
  const { format } = await searchParams
  const record = await getPlant(plant)
  if (!record) notFound()
  const spec = labelFormat(format)
  if (record.id !== plant) redirect(`/${record.id}/admin/labels?format=${spec.id}`)

  const access = await canPrintLabels(record.id, await headers())
  if (!access.ok) {
    return (
      <main className="mx-auto max-w-xl p-8 text-gray-900">
        <h1 className="mb-2 text-2xl font-bold">Print QR labels</h1>
        <p className="mb-4">{access.error}</p>
        <a href={`/${record.id}/admin`} className="text-red-700 underline">Sign in to {record.name} admin</a>
        <p className="mt-2 text-sm text-gray-600">Then come back to this page.</p>
      </main>
    )
  }

  let items
  try {
    items = buildLabelItems(record.id, await listEquipment(record.id))
  } catch {
    return (
      <main className="mx-auto max-w-xl p-8 text-gray-900">
        <h1 className="mb-2 text-2xl font-bold">Print QR labels</h1>
        <p>Could not load this plant&apos;s equipment. Try again in a minute.</p>
      </main>
    )
  }

  return (
    <main>
      <QrLabelPrinter plantId={record.id} plantName={record.name} items={items} initialFormat={spec.id} />
    </main>
  )
}
