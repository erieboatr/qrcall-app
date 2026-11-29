'use client'

import { useLang } from '@/lib/i18n/use-lang'

/**
 * One-tap English / Español switch. It always shows the language you would switch TO,
 * written in that language, so a Spanish-only person can find it.
 */
export function LanguageToggle({ className = '' }: { className?: string }) {
  const { lang, setLang, t } = useLang()
  return (
    <button
      type="button"
      onClick={() => setLang(lang === 'en' ? 'es' : 'en')}
      aria-label={t('lang.switchLabel')}
      lang={lang === 'en' ? 'es' : 'en'}
      className={`text-sm px-3 py-1 border rounded ${className}`}
    >
      {lang === 'en' ? 'Español' : 'English'}
    </button>
  )
}
