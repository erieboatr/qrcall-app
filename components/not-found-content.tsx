'use client'

import Link from 'next/link'
import { MarketingShell } from '@/components/marketing-shell'
import { useLang } from '@/lib/i18n/use-lang'

export function NotFoundContent() {
  const { t } = useLang()
  return (
    <MarketingShell>
      <div className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-3xl font-bold text-gray-900">{t('notFound.title')}</h1>
        <p className="mt-3 text-gray-600">{t('notFound.body')}</p>
        <Link
          href="/"
          className="mt-8 inline-block rounded-lg bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700"
        >
          {t('common.backToHome')}
        </Link>
      </div>
    </MarketingShell>
  )
}
