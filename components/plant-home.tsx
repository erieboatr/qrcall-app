'use client'

import { LanguageToggle } from '@/components/language-toggle'
import { useLang } from '@/lib/i18n/use-lang'

/** The plant's front page (qrcall.app/ppi): name, logo and the four big buttons. */
export function PlantHome({
  id,
  name,
  logo,
  demoCallHref,
}: {
  id: string
  name: string
  logo: string
  /** Only set for the demo plant. */
  demoCallHref: string | null
}) {
  const { t } = useLang()
  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <div className="w-full max-w-md rounded-xl bg-white p-8 text-center shadow-lg">
        <div className="mb-2 flex justify-end">
          <LanguageToggle />
        </div>
        <img src={logo} alt={t('plant.logoAlt', { name })} className="mx-auto mb-6 h-20 w-auto" />
        <h1 className="mb-2 text-3xl font-bold">{name}</h1>
        <p className="mb-8 text-gray-600">{t('plant.tagline')}</p>

        <div className="space-y-3">
          {demoCallHref && (
            <a
              href={demoCallHref}
              className="block w-full rounded-lg bg-red-600 py-3 font-semibold text-white hover:bg-red-700"
            >
              {t('plant.demoCall')}
            </a>
          )}
          <a
            href={`/board?plant=${encodeURIComponent(id)}`}
            className="block w-full rounded-lg bg-blue-600 py-3 font-semibold text-white hover:bg-blue-700"
          >
            {t('plant.board')}
          </a>
          <a
            href={`/tech-signup/sms?plant=${encodeURIComponent(id)}`}
            className="block w-full rounded-lg bg-green-600 py-3 font-semibold text-white hover:bg-green-700"
          >
            {t('plant.signup')}
          </a>
          <a
            href={`/${id}/admin`}
            className="block w-full rounded-lg bg-gray-800 py-3 font-semibold text-white hover:bg-gray-900"
          >
            {t('plant.admin')}
          </a>
        </div>
      </div>
    </main>
  )
}
