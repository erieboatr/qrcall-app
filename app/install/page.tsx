import { InstallAppButton } from '@/components/install-app-button'
import { MarketingShell } from '@/components/marketing-shell'
import { pageMetadata } from '@/lib/site'

export const metadata = pageMetadata({
  title: 'Put QRcall on your phone',
  description:
    'Add QRcall to your phone’s Home Screen in a few taps. For technicians and supervisors, on iPhone and Android.',
  path: '/install',
})

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="list-decimal space-y-2 pl-6 text-lg leading-relaxed">{children}</ol>
}

export default function InstallPage() {
  return (
    <MarketingShell>
      <article className="mx-auto max-w-3xl px-4 py-12 text-gray-800">
        <h1 className="mb-3 text-3xl font-bold text-gray-900">Put QRcall on your phone</h1>
        <p className="mb-6 text-lg">
          For technicians and supervisors. You get a QRcall icon on your Home Screen that opens
          full screen, like any other app. It takes about 30 seconds and it is free.
        </p>

        <div className="mb-10">
          <InstallAppButton />
        </div>

        <section className="mb-10" aria-labelledby="iphone">
          <h2 id="iphone" className="mb-3 text-2xl font-semibold text-gray-900">
            iPhone
          </h2>
          <Steps>
            <li>
              Open <strong>Safari</strong> and go to <strong>qrcall.app</strong>. Supervisors: first
              open your plant&apos;s <strong>Live Status Board</strong>, so the icon opens right to
              it.
            </li>
            <li>
              Tap the <strong>Share</strong> button (the square with an arrow pointing up, at the
              bottom of the screen).
            </li>
            <li>
              Scroll down and tap <strong>Add to Home Screen</strong>. If you do not see it, tap{' '}
              <strong>View More</strong> first.
            </li>
            <li>
              Leave the name as <strong>QRcall</strong> and tap <strong>Add</strong>.
            </li>
            <li>
              Open <strong>QRcall</strong> from your Home Screen. If it asks you to sign in, do it
              once. The app remembers you.
            </li>
          </Steps>
        </section>

        <section className="mb-10" aria-labelledby="android">
          <h2 id="android" className="mb-3 text-2xl font-semibold text-gray-900">
            Android
          </h2>
          <Steps>
            <li>
              Open <strong>Chrome</strong> and go to <strong>qrcall.app</strong>.
            </li>
            <li>
              Tap the <strong>three dots</strong> at the top right.
            </li>
            <li>
              Tap <strong>Install app</strong> (some phones say <strong>Add to Home screen</strong>,
              then <strong>Install</strong>).
            </li>
            <li>
              Tap <strong>Install</strong> to confirm. QRcall appears on your Home Screen and in
              your app list.
            </li>
          </Steps>
        </section>

        <section className="mb-10 rounded-lg bg-gray-50 p-5" aria-labelledby="good-to-know">
          <h2 id="good-to-know" className="mb-3 text-xl font-semibold text-gray-900">
            Good to know
          </h2>
          <ul className="list-disc space-y-2 pl-6">
            <li>
              <strong>Operators do not need this.</strong> To report a problem, scan the QR code on
              the machine with your phone camera, like always.
            </li>
            <li>
              Your text alerts do not change. QRcall still texts you when you are on duty.
            </li>
            <li>
              Scanning a machine QR code opens your regular browser, not the Home Screen icon. If
              the browser asks for your phone number and PIN, that is normal.
            </li>
            <li>
              The app needs a signal. With no connection it shows a &quot;No connection&quot; page
              instead of old information.
            </li>
            <li>
              To remove it, press and hold the QRcall icon and choose Remove (iPhone) or Uninstall
              (Android).
            </li>
          </ul>
        </section>

        <section lang="es" aria-labelledby="es-title">
          <h2 id="es-title" className="mb-3 text-2xl font-semibold text-gray-900">
            En español
          </h2>
          <p className="mb-3">
            <strong>iPhone:</strong> abra <strong>Safari</strong> en <strong>qrcall.app</strong>,
            toque <strong>Compartir</strong> (el cuadro con una flecha hacia arriba), luego{' '}
            <strong>Añadir a pantalla de inicio</strong> y <strong>Añadir</strong>.
          </p>
          <p className="mb-3">
            <strong>Android:</strong> abra <strong>Chrome</strong> en <strong>qrcall.app</strong>,
            toque los <strong>tres puntos</strong>, luego <strong>Instalar app</strong> e{' '}
            <strong>Instalar</strong>.
          </p>
          <p>
            Los operadores no necesitan esto: escaneen el código QR de la máquina con la cámara,
            como siempre.
          </p>
        </section>
      </article>
    </MarketingShell>
  )
}
