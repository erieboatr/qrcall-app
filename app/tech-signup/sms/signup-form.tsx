'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { createClient } from '@supabase/supabase-js'
import { joinPlant, supabaseJoinDb } from '@/lib/tech-join'
import { LanguageToggle } from '@/components/language-toggle'
import { Rich } from '@/components/rich'
import { isLang } from '@/lib/i18n'
import { setLang, useLang } from '@/lib/i18n/use-lang'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export default function SignupForm({ plantId }: { plantId: string }) {

  const [plantName, setPlantName] = useState('QRcall')
  const [logoUrl, setLogoUrl] = useState('/logo.png')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const { lang, t } = useLang()
  // The Language box follows the screen language, and changing it changes the screen too.
  const language = lang
  const setLanguage = (value: string) => {
    if (isLang(value)) setLang(value)
  }
  const [consent, setConsent] = useState(false)
  const [loading, setLoading] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    supabase
      .from('plants')
      .select('name, logo_url')
      .eq('id', plantId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.name) setPlantName(data.name)
        if (data?.logo_url) setLogoUrl(data.logo_url)
      })
  }, [plantId])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
  
    if (!consent) {
      setError(t('signup.consentRequired'))
      return
    }
  
    setLoading(true)
  
    // Add (or refresh) this technician at this plant. A number already at a
    // different plant is refused unless the owner approved it for more than
    // one plant; then it gets its own row here and the other plant is untouched.
    const result = await joinPlant(supabaseJoinDb(supabase), {
      name,
      phone,
      plantId,
      language,
      smsConsent: true,
    })

    if (!result.ok) {
      setLoading(false)
      setError(result.reason === 'other-plant' ? t('signup.otherPlant') : result.message)
      return
    }

    // Send confirmation SMS
    try {
      await fetch("https://slrxmogriwsnbondquwq.supabase.co/functions/v1/send-signup-confirmation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, name }),
      })
    } catch (err) {
      console.error("Confirmation SMS failed:", err)
    }
  
    setLoading(false)
    setDone(true)
  }

  if (done) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow p-8 max-w-md text-center">
          <Link href="/">
            <img src={logoUrl} alt={t('common.logoAlt')} className="h-16 mx-auto mb-4" />
          </Link>
          <h1 className="text-2xl font-bold mb-2 text-gray-900">{t('signup.doneTitle')}</h1>
          <p className="text-gray-700">{t('signup.doneBody')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 py-10 px-4">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow p-6">
        <div className="mb-2 flex justify-end">
          <LanguageToggle />
        </div>
        <div className="text-center mb-6">
          <Link href="/">
            <img src={logoUrl} alt={t('plant.logoAlt', { name: plantName })} className="h-16 mx-auto" />
          </Link>
          <h1 className="text-2xl font-bold mt-4 text-gray-900">{t('signup.title')}</h1>
          <p className="text-gray-700 text-sm mt-1">
            {t('signup.intro')}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label htmlFor="tech-name" className="block text-sm font-medium mb-1 text-gray-800">{t('signup.name')}</label>
            <input
              id="tech-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900"
            />
          </div>

          <div>
            <label htmlFor="tech-phone" className="block text-sm font-medium mb-1 text-gray-800">{t('signup.phone')}</label>
            <input
              id="tech-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              required
              placeholder="(555) 555-5555"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900"
            />
          </div>

          <div>
            <label htmlFor="tech-language" className="block text-sm font-medium mb-1 text-gray-800">{t('signup.language')}</label>
            <select
              id="tech-language"
              name="language"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-gray-900 bg-white"
            >
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </div>

          <div className="border border-gray-300 rounded-lg p-4 bg-gray-50">
            <h2 className="font-semibold text-gray-900">{t('signup.prefsTitle')}</h2>
            <p className="text-sm text-gray-700 mb-3">{t('signup.prefsHelp')}</p>

            <label htmlFor="sms-consent" className="flex items-start gap-2 cursor-pointer">
              <input
                id="sms-consent"
                name="sms_consent"
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1"
              />
              <div className="text-sm text-gray-900">
                <span className="font-medium">{t('signup.consentTitle')}</span>
                <div className="mt-1 font-bold">
                  <Rich text={t('signup.consentIntro')} />
                  <ul className="list-disc ml-5 mt-2 space-y-1 font-bold">
                    <li>{t('signup.consent1')}</li>
                    <li>{t('signup.consent2')}</li>
                    <li>{t('signup.consent3')}</li>
                    <li>{t('signup.consent4')}</li>
                    <li>{t('signup.consent5')}</li>
                  </ul>
                </div>
              </div>
            </label>
          </div>

          {error && <p className="text-red-600 text-sm">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-red-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50"
          >
            {loading ? t('signup.submitting') : t('signup.submit')}
          </button>
        </form>

        <div className="mt-6 text-center text-sm">
          <Link href="/privacy" className="text-red-600 hover:underline font-medium">{t('signup.privacy')}</Link>
          <span className="mx-2 text-gray-400">|</span>
          <Link href="/terms" className="text-red-600 hover:underline font-medium">{t('signup.terms')}</Link>
        </div>
      </div>
    </div>
  )
}
