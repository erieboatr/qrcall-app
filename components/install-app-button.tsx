'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

const STANDALONE_QUERY = '(display-mode: standalone)'

function subscribeStandalone(onChange: () => void) {
  const query = window.matchMedia(STANDALONE_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

function getStandalone() {
  const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  return iosStandalone || window.matchMedia(STANDALONE_QUERY).matches
}

/**
 * Android / Chrome only: shows a real "Install" button when the browser says the
 * app can be installed. On iPhone (no such button exists) it shows nothing and
 * the written steps on the page are the way to do it.
 */
export function InstallAppButton() {
  const standalone = useSyncExternalStore(subscribeStandalone, getStandalone, () => false)
  const [promptEvent, setPromptEvent] = useState<InstallPromptEvent | null>(null)
  const [installed, setInstalled] = useState(false)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    function onPrompt(event: Event) {
      event.preventDefault()
      setPromptEvent(event as InstallPromptEvent)
    }
    function onInstalled() {
      setInstalled(true)
      setPromptEvent(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (standalone) {
    return (
      <p className="rounded-lg bg-green-50 p-4 font-semibold text-green-800">
        You are using the QRcall app. You are all set.
      </p>
    )
  }
  if (installed) {
    return (
      <p className="rounded-lg bg-green-50 p-4 font-semibold text-green-800">
        QRcall is installed. Look for the QRcall icon on your phone.
      </p>
    )
  }
  if (!promptEvent || dismissed) return null

  async function install() {
    if (!promptEvent) return
    await promptEvent.prompt()
    const choice = await promptEvent.userChoice
    setPromptEvent(null)
    if (choice.outcome === 'dismissed') setDismissed(true)
  }

  return (
    <div className="rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="mb-3 font-semibold text-gray-900">Install QRcall on this phone</p>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={install}
          className="rounded-lg bg-red-600 px-6 py-3 font-semibold text-white hover:bg-red-700"
        >
          Install app
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="text-sm text-gray-700 underline"
        >
          Not now
        </button>
      </div>
    </div>
  )
}
