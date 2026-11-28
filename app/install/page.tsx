import type { Metadata } from 'next'
import { InstallAppButton } from '@/components/install-app-button'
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

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="list-decimal space-y-2 pl-6 text-lg leading-relaxed">{children}</ol>
}

export default async function InstallPage({ searchParams }: InstallPageProps) {
  const plant = await plantFromQuery(searchParams)
  const plantHref = plant ? `/${encodeURIComponent(plant.id)}` : null
  const plantPage = plant ? (
    <>
      your plant&apos;s page, <strong>{plant.name}</strong> (the button above)
    </>
  ) : (
    <>
      your plant&apos;s QRcall page. It is the page with the <strong>Live Status Board</strong> and{' '}
      <strong>Tech Signup</strong> buttons, for example <strong>qrcall.app/ppi</strong>. Your supervisor or the flyer has
      your plant&apos;s address
    </>
  )

  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-4 py-12 text-gray-800">
        <h1 className="mb-3 text-3xl font-bold text-gray-900">Put QRcall on your phone</h1>
        <p className="mb-6 text-lg">
          For technicians and supervisors. You get an icon on your Home Screen that opens full screen, like any other
          app. If your plant has a logo, the icon is your plant&apos;s logo and it opens your plant&apos;s page. It
          takes about 30 seconds and it is free.
        </p>

        {plant && plantHref && (
          <div className="mb-8 rounded-lg border-2 border-red-600 bg-red-50 p-5">
            <p className="mb-3 text-lg font-semibold text-gray-900">Step 1: open your plant&apos;s page</p>
            <a
              href={plantHref}
              className="inline-block rounded-lg bg-red-600 px-6 py-3 text-lg font-semibold text-white hover:bg-red-700"
            >
              Open {plant.name}
            </a>
            <p className="mt-3">
              Do the steps below <strong>on that page</strong>, so the icon is made for your plant.
            </p>
          </div>
        )}

        <div className="mb-10">
          <InstallAppButton />
        </div>

        <section className="mb-10" aria-labelledby="iphone">
          <h2 id="iphone" className="mb-3 text-2xl font-semibold text-gray-900">
            iPhone
          </h2>
          <Steps>
            <li>
              Open <strong>Safari</strong> and go to {plantPage}. Do this first, then add it to your Home Screen.
            </li>
            <li>
              Tap the <strong>Share</strong> button (the square with an arrow pointing up, at the bottom of the
              screen).
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>. If you do not see it, tap{' '}
              <strong>View More</strong> first.
            </li>
            <li>
              Tap <strong>Add</strong>.
            </li>
            <li>
              Open the new icon from your Home Screen. If it asks you to sign in, do it once. The app remembers you.
            </li>
          </Steps>
        </section>

        <section className="mb-10" aria-labelledby="android">
          <h2 id="android" className="mb-3 text-2xl font-semibold text-gray-900">
            Android
          </h2>
          <Steps>
            <li>
              Open <strong>Chrome</strong> and go to {plantPage}. Do this first.
            </li>
            <li>
              Tap the <strong>three dots</strong> at the top right.
            </li>
            <li>
              Tap <strong>Install app</strong> (some phones say <strong>Add to Home screen</strong>, then{' '}
              <strong>Install</strong>).
            </li>
            <li>
              Tap <strong>Install</strong> to confirm. The icon appears on your Home Screen and in your app list.
            </li>
          </Steps>
        </section>

        <section className="mb-10 rounded-lg bg-gray-50 p-5" aria-labelledby="good-to-know">
          <h2 id="good-to-know" className="mb-3 text-xl font-semibold text-gray-900">
            Good to know
          </h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Operators do not need this.</strong> To report a problem, scan the QR code on the machine with
              your phone camera, like always.
            </li>
            <li>Your text alerts do not change. QRcall still texts you when you are on duty.</li>
            <li>
              Already put QRcall on your phone before? Press and hold the old icon and remove it, then add it again from
              your plant&apos;s page. Your phone keeps the old icon until you do.
            </li>
            <li>
              Scanning a machine QR code opens your regular browser, not the Home Screen icon. If the browser asks for
              your phone number and PIN, that is normal.
            </li>
            <li>
              The app needs a signal. With no connection it shows a &quot;No connection&quot; page instead of old
              information.
            </li>
            <li>
              To remove it, press and hold the icon and choose Remove (iPhone) or Uninstall (Android).
            </li>
          </ul>
        </section>

        <section lang="es" aria-labelledby="es-title">
          <h2 id="es-title" className="mb-3 text-2xl font-semibold text-gray-900">
            En español
          </h2>
          <p className="mb-3">
            Primero abra la página de su planta{plant ? <> (<strong>{plant.name}</strong>)</> : null}. Luego:
          </p>
          <p className="mb-3">
            <strong>iPhone:</strong> en <strong>Safari</strong>, toque <strong>Compartir</strong> (el cuadro con una
            flecha hacia arriba), luego <strong>Añadir a pantalla de inicio</strong> y <strong>Añadir</strong>.
          </p>
          <p className="mb-3">
            <strong>Android:</strong> en <strong>Chrome</strong>, toque los <strong>tres puntos</strong>, luego{' '}
            <strong>Instalar app</strong> e <strong>Instalar</strong>.
          </p>
          <p>
            Los operadores no necesitan esto: escaneen el código QR de la máquina con la cámara, como siempre.
          </p>
        </section>
      </article>
    </MarketingShell>
  )
}
