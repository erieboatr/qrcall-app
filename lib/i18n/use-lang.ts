'use client'

import { useCallback, useEffect, useSyncExternalStore } from 'react'
import {
  LANG_STORAGE_KEY,
  DEFAULT_LANG,
  isLang,
  langFromTag,
  pickLang,
  translate,
  type Lang,
  type MessageKey,
} from './index'

/**
 * The language for this phone, shared by every screen.
 *
 *   const { lang, setLang, t } = useLang()
 *   <h1>{t('call.title')}</h1>
 *
 * The server and the first paint are always English (so nothing mismatches); right
 * after that the screen switches to the saved choice, ?lang=, or the phone's language.
 * Changing the language on one screen changes it everywhere and is remembered.
 */

const listeners = new Set<() => void>()

function readSaved(): string | null {
  try {
    return window.localStorage.getItem(LANG_STORAGE_KEY)
  } catch {
    return null
  }
}

function save(lang: Lang) {
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang)
  } catch {
    // Private mode: the choice just lasts until the page is closed.
    memoryChoice = lang
  }
}

let memoryChoice: Lang | null = null

function getSnapshot(): Lang {
  const urlParam = new URLSearchParams(window.location.search).get('lang')
  const fromUrl = langFromTag(urlParam)
  // A ?lang= link also becomes this phone's saved choice, so it sticks after the next tap.
  if (fromUrl && readSaved() !== fromUrl) save(fromUrl)
  return pickLang({
    urlParam,
    saved: readSaved() ?? memoryChoice,
    browserLanguages: navigator.languages?.length ? navigator.languages : [navigator.language],
  })
}

function getServerSnapshot(): Lang {
  return DEFAULT_LANG
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function setLang(next: Lang) {
  if (!isLang(next)) return
  save(next)
  listeners.forEach((listener) => listener())
}

export function useLang() {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    // Screen readers and the browser's own translate prompt use this.
    document.documentElement.lang = lang
  }, [lang])

  const t = useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang]
  )
  return { lang, setLang, t }
}
