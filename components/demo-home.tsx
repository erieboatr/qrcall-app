'use client'

import { useEffect } from 'react'
import { LanguageToggle } from '@/components/language-toggle'
import { useLang } from '@/lib/i18n/use-lang'
import { DEMO_MACHINES, DEMO_QR_SRC, demoCallPath } from '@/lib/demo'

/** The public demo plant home: printable-style QR codes plus tap buttons. */
export function DemoHome({
  id,
  name,
  logo,
}: {
  id: string
  name: string
  logo: string
}) {
  const { t } = useLang()

  useEffect(() => {
    fetch('/api/demo/cleanup', { cache: 'no-store' }).catch(() => undefined)
  }, [])

  return (
    <main className="min-h-screen bg-gray-50 p-6">
      <div className="mx-auto w-full max-w-3xl rounded-xl bg-white p-8 shadow-lg">
        <div className="mb-2 flex justify-end">
          <LanguageToggle />
        </div>
        <img src={logo} alt={t('plant.logoAlt', { name })} className="mx-auto mb-6 h-20 w-auto" />
        <h1 className="mb-2 text-center text-3xl font-bold">{t('demo.title')}</h1>
        <p className="mx-auto mb-8 max-w-lg text-center text-gray-600">{t('demo.intro')}</p>

        <div className="grid gap-6 sm:grid-cols-3">
          {DEMO_MACHINES.map((machine) => (
            <a
              key={machine.slug}
              href={demoCallPath(machine)}
              className="flex flex-col items-center rounded-lg border border-gray-200 bg-gray-50 p-4 text-center hover:border-red-600 hover:bg-red-50"
            >
              <img
                src={DEMO_QR_SRC[machine.slug]}
                alt=""
                className="mb-3 h-40 w-40 bg-white p-1"
              />
              <span className="font-semibold text-gray-900">{machine.name}</span>
              <span className="text-sm text-gray-600">{machine.location}</span>
              <span className="mt-2 text-xs text-gray-500">{t('demo.scanHint')}</span>
            </a>
          ))}
        </div>

        <p className="mt-8 text-center text-sm font-medium text-gray-700">{t('demo.orTap')}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">
          {DEMO_MACHINES.map((machine) => (
            <a
              key={`${machine.slug}-btn`}
              href={demoCallPath(machine)}
              className="rounded-lg bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700"
            >
              {machine.name}
            </a>
          ))}
        </div>

        <p className="mt-8 text-center text-sm text-gray-600">{t('demo.note')}</p>

        <div className="mt-8 space-y-3">
          <a
            href={`/board?plant=${encodeURIComponent(id)}`}
            className="block w-full rounded-lg bg-blue-600 py-3 text-center font-semibold text-white hover:bg-blue-700"
          >
            {t('plant.board')}
          </a>
          <a
            href={`/${encodeURIComponent(id)}/print`}
            className="block w-full rounded-lg border border-gray-300 py-3 text-center font-semibold text-gray-900 hover:bg-gray-50"
          >
            {t('demo.printSheet')}
          </a>
          <a
            href={`/${encodeURIComponent(id)}/admin`}
            className="block text-center text-sm text-gray-500 underline"
          >
            {t('plant.admin')}
          </a>
        </div>
      </div>
    </main>
  )
}
