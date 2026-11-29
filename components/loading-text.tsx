'use client'

import { useLang } from '@/lib/i18n/use-lang'
import type { MessageKey } from '@/lib/i18n'

/** "Loading..." in the person's language, for Suspense fallbacks. */
export function LoadingText({ className, messageKey = 'common.loading' }: { className?: string; messageKey?: MessageKey }) {
  const { t } = useLang()
  return <div className={className}>{t(messageKey)}</div>
}
