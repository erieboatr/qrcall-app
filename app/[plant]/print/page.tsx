import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { PrintButton } from '@/components/print-button'
import { DEMO_MACHINES, DEMO_QR_SRC, demoCallUrl } from '@/lib/demo'
import { DEMO_PLANT_ID, getPlant } from '@/lib/plants'
import { pageMetadata } from '@/lib/site'

export const instant = false

type Props = { params: Promise<{ plant: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { plant } = await params
  const record = await getPlant(plant)
  if (!record || record.id !== DEMO_PLANT_ID) return { title: 'Page not found' }
  return pageMetadata({
    title: 'Try QRcall — scan a machine',
    description: 'Printable one-page demo QR sheet. Scan a machine to try a QRcall service call.',
    path: `/${record.id}/print`,
  })
}

export default async function DemoPrintPage({ params }: Props) {
  const { plant } = await params
  const record = await getPlant(plant)
  if (!record) notFound()
  if (record.id !== plant) redirect(`/${record.id}/print`)
  if (record.id !== DEMO_PLANT_ID) notFound()

  const logo = record.logo_url || '/logo.png'

  return (
    <main className="demo-print mx-auto min-h-screen max-w-4xl bg-white p-8 text-gray-900">
      <style>{`
        @media print {
          a { color: inherit; text-decoration: none; }
          .no-print { display: none !important; }
        }
        @page { size: letter; margin: 0.5in; }
      `}</style>
      <PrintButton
        href={`/${record.id}`}
        hrefLabel="Back to the demo"
        label="Print this page"
      />
      <article>
        <header className="mb-6 flex items-center gap-4 border-b-4 border-red-600 pb-4">
          <img src={logo} alt="QRcall logo" className="h-16 w-auto" />
          <div>
            <h1 className="text-3xl font-bold leading-tight">Try QRcall — scan a machine</h1>
            <p className="mt-1 text-gray-700">
              Use your phone’s camera, fill in the short form, then look at the live board.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-6">
          {DEMO_MACHINES.map((machine) => (
            <div key={machine.slug} className="text-center">
              <img
                src={DEMO_QR_SRC[machine.slug]}
                alt={`QR code for ${machine.name}`}
                className="mx-auto h-48 w-48 bg-white"
              />
              <p className="mt-3 text-xl font-bold">{machine.name}</p>
              <p className="text-gray-600">{machine.location}</p>
              <p className="mt-1 break-all text-xs text-gray-500">{demoCallUrl(machine).replace('https://www.', '')}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 text-sm text-gray-700">
          This is a demo. No real plant technicians will be dispatched. Leave your number on the
          form only if you want Robert to follow up.
        </p>
        <p className="mt-4 text-sm text-gray-600">
          En español: escanee un código con la cámara, llene el formulario y mire el tablero en vivo.
          Es una demostración. Deje su número solo si desea que le contactemos.
        </p>
        <footer className="mt-8 border-t pt-4 text-center text-sm text-gray-600">
          qrcall.app · Questions? 440-5-QRCALL · (440) 577-2255 · sales@qrcall.app
        </footer>
      </article>
    </main>
  )
}
