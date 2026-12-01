'use client'
import { Suspense, useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { TechOnCall } from '@/components/tech-on-call'
import { LanguageToggle } from '@/components/language-toggle'
import { LoadingText } from '@/components/loading-text'
import { useLang } from '@/lib/i18n/use-lang'
import { PRIORITIES, valueLabel } from '@/lib/i18n'
import { formatTechAlertText, isDemoPlant } from '@/lib/demo'
import { cleanAssetCode, missingAssetCodeColumn } from '@/lib/equipment'

type ExistingCall = {
  id?: string | null
  equipment_name?: string | null
  location?: string | null
  priority?: string | null
  status?: string | null
  description?: string | null
  work_notes?: string | null
  submitter_name?: string | null
  photo_url?: string | null
}

function CallForm() {
  const searchParams = useSearchParams()
  const urlPlant = searchParams.get('plant') || 'QRcall'
  const urlEquip = searchParams.get('equip') || ''
  const urlLoc = searchParams.get('loc') || ''
  // Asset code from the QR label (`id`), e.g. PPI's stickers: &id=323.0 -> "323". Read only.
  const assetCode = cleanAssetCode(searchParams.get('id'))
  const urlKey = `${urlPlant}|${urlEquip}|${urlLoc}|${assetCode ?? ''}`
  const demo = isDemoPlant(urlPlant)
  const { lang, t } = useLang()
  const [plant, setPlant] = useState(urlPlant)
  const [logoUrl, setLogoUrl] = useState<string | null>(null)
  const [equip, setEquip] = useState(urlEquip)
  const [loc, setLoc] = useState(urlLoc)
  const [seenUrl, setSeenUrl] = useState(urlKey)
  const [priority, setPriority] = useState('Medium')
  const [description, setDescription] = useState('')
  const [submitter, setSubmitter] = useState('')
  const [company, setCompany] = useState('')
  const [visitorPhone, setVisitorPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [photo, setPhoto] = useState<File | null>(null)
  const [honeypot, setHoneypot] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [alertText, setAlertText] = useState('')
  const [existingCall, setExistingCall] = useState<ExistingCall | null>(null)
  const devPreview = process.env.NODE_ENV === 'development' ? searchParams.get('preview') : null

  if (seenUrl !== urlKey) {
    setSeenUrl(urlKey)
    setPlant(urlPlant)
    setEquip(urlEquip)
    setLoc(urlLoc)
    setSubmitted(false)
    setExistingCall(null)
    setAlertText('')
  }

  useEffect(() => {
    let ignore = false
    supabase
      .from('plants')
      .select('logo_url')
      .eq('id', urlPlant)
      .maybeSingle()
      .then(({ data }) => {
        if (!ignore && data?.logo_url) setLogoUrl(data.logo_url)
      })
    // The demo plant always shows a fresh form so the next visitor can try it.
    if (demo || devPreview || !urlEquip) return () => { ignore = true }
    supabase
      .from('service_calls')
      .select('id, equipment_name, location, priority, status, description, work_notes, submitter_name, photo_url')
      .eq('equipment_name', urlEquip)
      .eq('plant_id', urlPlant)
      .in('status', ['Open', 'Waiting', 'Arrived', 'Needs More Work'])
      .order('submitted_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (!ignore && data) setExistingCall(data)
      })
    return () => { ignore = true }
  }, [urlPlant, urlEquip, devPreview, demo])

  function isRateLimited() {
    const key = 'qrcall_last_submit'
    const last = localStorage.getItem(key)
    const now = Date.now()
    if (last && now - parseInt(last) < 60_000) return true
    localStorage.setItem(key, now.toString())
    return false
  }

  async function uploadPhoto(): Promise<string | null> {
    if (!photo) return null
    const fileName = `${Date.now()}-${photo.name}`
    const { error: uploadError } = await supabase.storage.from('call-photos').upload(fileName, photo)
    if (uploadError) {
      console.error("Upload error:", uploadError)
      alert(t('call.photoFailed', { message: uploadError.message }))
      return null
    }
    const { data: urlData } = supabase.storage.from('call-photos').getPublicUrl(fileName)
    return urlData.publicUrl
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (honeypot) return
    if (visitorPhone.trim() && !consent) {
      alert(t('call.consentRequired'))
      return
    }
    if (isRateLimited()) {
      alert(t('call.rateLimited'))
      return
    }
    setLoading(true)
    const photoUrl = await uploadPhoto()

    if (demo) {
      try {
        const response = await fetch('/api/demo/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            plantId: plant,
            equipmentName: equip,
            location: loc,
            priority,
            description,
            submitterName: submitter,
            company,
            phone: visitorPhone,
            consent,
            language: lang,
            photoUrl,
            website: honeypot,
          }),
        })
        const data = (await response.json().catch(() => ({}))) as { error?: string; alertText?: string }
        setLoading(false)
        if (!response.ok) {
          alert(t('call.submitFailed', { message: data.error || String(response.status) }))
          return
        }
        setAlertText(data.alertText || formatTechAlertText({
          plantId: plant,
          equipmentName: equip,
          location: loc,
          priority,
          lead: consent && visitorPhone.trim()
            ? { name: submitter, company, phone: visitorPhone.trim(), consented: true }
            : null,
        }))
        setSubmitted(true)
        return
      } catch (error) {
        setLoading(false)
        alert(t('call.submitFailed', { message: error instanceof Error ? error.message : 'network' }))
        return
      }
    }

    const call = {
      equipment_name: equip,
      location: loc,
      priority,
      description,
      photo_url: photoUrl,
      status: 'Waiting',
      language: lang,
      plant_id: plant,
      submitter_name: submitter,
    }
    const row: Record<string, unknown> = assetCode ? { ...call, asset_code: assetCode } : call
    let { error } = await supabase.from('service_calls').insert(row)
    // Never lose a call over the asset code: if the database has no asset_code column yet, save without it.
    if (error && assetCode && missingAssetCodeColumn(error)) {
      ;({ error } = await supabase.from('service_calls').insert(call))
    }

    setLoading(false)
    if (!error) {
      setSubmitted(true)
    } else {
      alert(t('call.submitFailed', { message: error.message || JSON.stringify(error) }))
    }
  }

  const previewCall = devPreview === 'open' ? {
    equipment_name: searchParams.get('equip') || 'Preview machine',
    location: searchParams.get('loc') || 'Preview location',
    priority: 'Medium',
    description: 'Preview only. This call is not saved.',
    status: 'Waiting',
    submitter_name: 'Preview operator',
  } : null
  const openCall = previewCall || existingCall

  if (submitted || devPreview === 'submitted') {
    const backPlant = devPreview === 'submitted' ? (searchParams.get('plant') || 'preview') : plant
    const backEquip = devPreview === 'submitted' ? (searchParams.get('equip') || 'Preview machine') : equip
    const backLoc = devPreview === 'submitted' ? (searchParams.get('loc') || 'Preview location') : loc
    const backHref = devPreview === 'submitted'
      ? `/call?preview=open&plant=${encodeURIComponent(backPlant)}&equip=${encodeURIComponent(backEquip)}&loc=${encodeURIComponent(backLoc)}`
      : `/call?plant=${backPlant}&equip=${encodeURIComponent(backEquip)}${assetCode ? `&id=${encodeURIComponent(assetCode)}` : ''}&loc=${encodeURIComponent(backLoc)}`
    const sample = alertText || formatTechAlertText({
      plantId: plant,
      equipmentName: backEquip,
      location: backLoc,
      priority,
    })
    return (
      <div className="p-6 text-center">
        <div className="flex justify-end mb-2">
          <LanguageToggle />
        </div>
        <img src={logoUrl || '/logo.png'} alt={t('common.logoAlt')} className="h-12 mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-green-600">{t('call.successTitle')}</h1>
        <p className="mt-2">{t('call.successMsg')}</p>
        {demo && (
          <div className="mx-auto mt-4 max-w-md rounded border border-gray-200 bg-gray-50 p-4 text-left">
            <p className="text-sm font-medium text-gray-700">{t('call.sampleSms')}</p>
            <p className="mt-2 font-mono text-sm text-gray-900">{sample}</p>
            <p className="mt-3 text-xs text-gray-600">{t('call.demoHint')}</p>
          </div>
        )}
        <p className="mt-4 text-sm text-gray-600">{t('call.returnHint')}</p>
        <div className="mt-6 space-y-3">
          <a href={backHref} className="block w-full bg-blue-600 text-white py-2 rounded font-medium">
            {t('call.backToMachine')}
          </a>
          <a href={`/board?plant=${plant}`} className="block w-full bg-gray-600 text-white py-2 rounded font-medium">
            {t('call.viewBoard')}
          </a>
        </div>
      </div>
    )
  }

  if (openCall) {
    return (
      <div className="max-w-md mx-auto p-4">
        <img src={logoUrl || '/logo.png'} alt={t('common.logoAlt')} className="h-12 mx-auto mb-4" />
        <div className="flex justify-end mb-2">
          <LanguageToggle />
        </div>
        <TechOnCall plantId={plant} call={openCall} />
        <a href={`/board?plant=${encodeURIComponent(plant)}`} className="block w-full bg-gray-600 text-white py-2 rounded font-medium text-center mt-4">
          {t('call.viewBoard')}
        </a>
      </div>
    )
  }

  return (
    <div className="max-w-md mx-auto p-4">
      <img src={logoUrl || '/logo.png'} alt={t('common.logoAlt')} className="h-12 mx-auto mb-4" />
      <div className="flex justify-end mb-2">
        <LanguageToggle />
      </div>
      <h1 className="text-2xl font-bold mb-4">{t('call.title')}</h1>
      {demo && <p className="mb-4 text-sm text-gray-600">{t('call.demoHint')}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <input
          type="text"
          name="website"
          value={honeypot}
          onChange={e => setHoneypot(e.target.value)}
          style={{ display: 'none' }}
          tabIndex={-1}
          autoComplete="off"
        />
        <div>
          <label className="block text-sm font-medium">{t('call.submitter')}</label>
          <input className="w-full border rounded p-2" value={submitter} onChange={(e) => setSubmitter(e.target.value)} required />
        </div>
        {demo && (
          <>
            <div>
              <label className="block text-sm font-medium">{t('call.company')}</label>
              <input className="w-full border rounded p-2" value={company} onChange={(e) => setCompany(e.target.value)} autoComplete="organization" />
            </div>
            <div>
              <label className="block text-sm font-medium">{t('call.visitorPhone')}</label>
              <input className="w-full border rounded p-2" type="tel" value={visitorPhone} onChange={(e) => setVisitorPhone(e.target.value)} autoComplete="tel" />
            </div>
            <label className="flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                className="mt-1"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                {t('call.consent')}{' '}
                <a href="/privacy" className="text-red-700 underline">{t('call.privacy')}</a>
                {' '}{t('call.consentAnd')}{' '}
                <a href="/terms" className="text-red-700 underline">{t('call.terms')}</a>.
              </span>
            </label>
          </>
        )}
        <div>
          <label className="block text-sm font-medium">{t('call.equipment')}</label>
          <input className="w-full border rounded p-2" value={equip} onChange={(e) => setEquip(e.target.value)} required />
        </div>
        <div>
          <label className="block text-sm font-medium">{t('call.location')}</label>
          <input className="w-full border rounded p-2" value={loc} onChange={(e) => setLoc(e.target.value)} />
        </div>
        {assetCode && (
          <p className="text-sm text-gray-700">
            <span className="font-medium">{t('call.assetCode')}</span> {assetCode}
          </p>
        )}
        <div>
          <label className="block text-sm font-medium">{t('call.priority')}</label>
          <select className="w-full border rounded p-2" value={priority} onChange={(e) => setPriority(e.target.value)}>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>{valueLabel(lang, 'priority', value)}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm font-medium">{t('call.description')}</label>
          <textarea className="w-full border rounded p-2" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </div>
        <div>
          <label className="block text-sm font-medium">{t('call.photo')}</label>
          <input type="file" accept="image/*" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
        </div>
        <button type="submit" disabled={loading} className="w-full bg-blue-600 text-white py-2 rounded font-medium">
          {loading ? t('call.submitting') : t('call.submit')}
        </button>
      </form>
    </div>
  )
}

export default function CallPage() {
  return (
    <Suspense fallback={<LoadingText className="p-6 text-center" />}>
      <CallForm />
    </Suspense>
  )
}
