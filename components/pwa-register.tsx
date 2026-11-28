'use client'

import { useEffect } from 'react'

/** Registers the tiny offline-page service worker (public/sw.js). Renders nothing. */
export function PwaRegister() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Not fatal: the site works exactly the same without it.
    })
  }, [])
  return null
}
