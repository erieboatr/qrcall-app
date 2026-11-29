'use client'

import { InstallAppButton } from '@/components/install-app-button'
import { LanguageToggle } from '@/components/language-toggle'
import { Rich } from '@/components/rich'
import type { MessageKey } from '@/lib/i18n'
import { useLang } from '@/lib/i18n/use-lang'

function Steps({ keys, vars }: { keys: MessageKey[]; vars: Record<string, string> }) {
  const { t } = useLang()
  return (
    <ol className="list-decimal space-y-2 pl-6 text-lg leading-relaxed">
      {keys.map((key) => (
        <li key={key}>
          <Rich text={t(key, vars)} />
        </li>
      ))}
    </ol>
  )
}

/**
 * Body of /install, in English or Spanish. The page itself (a server component) looks up
 * the plant and passes the plain name and link in; all wording lives in lib/i18n/messages.ts.
 */
export function InstallGuide({ plantName, plantHref }: { plantName: string | null; plantHref: string | null }) {
  const { t } = useLang()
  const plantPage = plantName ? t('install.plantPageNamed', { name: plantName }) : t('install.plantPageGeneric')

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 text-gray-800">
      <div className="mb-4 flex justify-end">
        <LanguageToggle />
      </div>
      <h1 className="mb-3 text-3xl font-bold text-gray-900">{t('install.title')}</h1>
      <p className="mb-6 text-lg">{t('install.intro')}</p>

      {plantName && plantHref && (
        <div className="mb-8 rounded-lg border-2 border-red-600 bg-red-50 p-5">
          <p className="mb-3 text-lg font-semibold text-gray-900">{t('install.step1Title')}</p>
          <a
            href={plantHref}
            className="inline-block rounded-lg bg-red-600 px-6 py-3 text-lg font-semibold text-white hover:bg-red-700"
          >
            {t('install.openPlant', { name: plantName })}
          </a>
          <p className="mt-3">
            <Rich text={t('install.doOnThatPage')} />
          </p>
        </div>
      )}

      <div className="mb-10">
        <InstallAppButton />
      </div>

      <section className="mb-10" aria-labelledby="iphone">
        <h2 id="iphone" className="mb-3 text-2xl font-semibold text-gray-900">
          {t('install.iphone')}
        </h2>
        <Steps
          keys={['install.ios1', 'install.ios2', 'install.ios3', 'install.ios4', 'install.ios5']}
          vars={{ plantPage }}
        />
      </section>

      <section className="mb-10" aria-labelledby="android">
        <h2 id="android" className="mb-3 text-2xl font-semibold text-gray-900">
          {t('install.android')}
        </h2>
        <Steps keys={['install.and1', 'install.and2', 'install.and3', 'install.and4']} vars={{ plantPage }} />
      </section>

      <section className="mb-10 rounded-lg bg-gray-50 p-5" aria-labelledby="good-to-know">
        <h2 id="good-to-know" className="mb-3 text-xl font-semibold text-gray-900">
          {t('install.goodToKnow')}
        </h2>
        <ul className="list-disc space-y-2 pl-6">
          {(
            [
              'install.know1',
              'install.know2',
              'install.know3',
              'install.know4',
              'install.know5',
              'install.know6',
            ] as const
          ).map((key) => (
            <li key={key}>
              <Rich text={t(key)} />
            </li>
          ))}
        </ul>
      </section>
    </article>
  )
}
