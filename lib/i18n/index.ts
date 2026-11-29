import { en, es, type MessageKey } from './messages'
import { SERVER_ERRORS_ES } from './server-errors'

export type Lang = 'en' | 'es'
export const LANGS: readonly Lang[] = ['en', 'es']
export const DEFAULT_LANG: Lang = 'en'
/** localStorage key that remembers the language on this phone. */
export const LANG_STORAGE_KEY = 'qrcall_lang'

export type { MessageKey }

/** Priority values as stored in the database, most urgent first. */
export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low'] as const

const dictionaries: Record<Lang, Record<MessageKey, string>> = { en, es }

export function isLang(value: unknown): value is Lang {
  return value === 'en' || value === 'es'
}

/** "es", "es-MX", "ES_us" -> "es". Anything else (or empty) -> undefined. */
export function langFromTag(tag: string | null | undefined): Lang | undefined {
  const primary = (tag || '').trim().toLowerCase().split(/[-_]/)[0]
  return isLang(primary) ? primary : undefined
}

/**
 * Which language to show, first match wins:
 *  1. ?lang=es in the address (lets a QR code or link force a language)
 *  2. the choice this phone saved earlier
 *  3. the phone's own language list (Spanish phone -> Spanish)
 *  4. English
 */
export function pickLang(input: {
  urlParam?: string | null
  saved?: string | null
  browserLanguages?: readonly string[] | null
}): Lang {
  const fromUrl = langFromTag(input.urlParam)
  if (fromUrl) return fromUrl
  if (isLang(input.saved)) return input.saved
  for (const tag of input.browserLanguages ?? []) {
    const found = langFromTag(tag)
    if (found) return found
  }
  return DEFAULT_LANG
}

/**
 * Look a message up. Falls back to English, then to the key itself, so a missing
 * translation can never blank out the screen. `{name}` placeholders are filled from `vars`.
 */
export function translate(lang: Lang, key: MessageKey, vars?: Record<string, string | number>): string {
  const text = dictionaries[lang][key] ?? dictionaries.en[key] ?? key
  if (!vars) return text
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole))
}

/**
 * Display label for a stored value such as a priority ("Critical") or status
 * ("Needs More Work"). An unknown value is shown as stored, never hidden.
 */
export function valueLabel(lang: Lang, kind: 'priority' | 'status', value: string | null | undefined): string {
  if (!value) return ''
  const key = `${kind}.${value}` as MessageKey
  return key in en ? translate(lang, key) : value
}

/** Spanish version of an English API error, or the original text when there is none. */
export function translateServerError(lang: Lang, message: string | null | undefined, fallbackKey: MessageKey): string {
  if (!message) return translate(lang, fallbackKey)
  if (lang === 'es') return SERVER_ERRORS_ES[message] ?? message
  return message
}

/** Date and time in the person's language. English keeps the phone's own format, as before. */
export function formatDateTime(lang: Lang, iso: string): string {
  return new Date(iso).toLocaleString(lang === 'es' ? 'es' : undefined)
}
