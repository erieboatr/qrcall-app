'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import MultiPlantPhones from '@/components/multi-plant-phones'

type Tech = { id: string; name: string; phone: string }
type DemoLead = {
  name: string | null
  company: string | null
  phone: string | null
  consented: boolean
  equipment_name: string | null
  location: string | null
  description: string | null
  created_at: string
}

function formatLeadTime(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date) + ' Eastern'
}

type PlantRow = { id: string; name: string; hasPassword: boolean }
type Screen = 'loading' | 'login' | 'setup' | 'console'
type ApiBody = { error?: string; message?: string; needsSetup?: boolean; [key: string]: unknown }

async function api(path: string, body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: ApiBody }> {
  try {
    const response = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const data = (await response.json().catch(() => ({}))) as ApiBody
    return { ok: response.ok, status: response.status, data }
  } catch {
    return { ok: false, status: 0, data: { error: 'Could not reach the server.' } }
  }
}

/**
 * Owner console. Only the QRcall owner signs in here (owner password; phase 2 adds an
 * authenticator-app code). Plant managers use qrcall.app/<plant>/admin with their own
 * plant's password.
 */
function AdminContent() {
  const searchParams = useSearchParams()
  const plantParam = searchParams.get('plant') || ''

  const [screen, setScreen] = useState<Screen>('loading')
  const [password, setPassword] = useState('')
  const [setupCode, setSetupCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [newPassword2, setNewPassword2] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [loginMessage, setLoginMessage] = useState('')
  const [ownerSetUp, setOwnerSetUp] = useState(true)

  const [logoUrl, setLogoUrl] = useState('/logo.png')
  const [plants, setPlants] = useState<PlantRow[]>([])
  const [plantPasswords, setPlantPasswords] = useState<Record<string, string>>({})
  const [plant, setPlant] = useState(plantParam || 'ppi')
  const [techs, setTechs] = useState<Tech[]>([])
  const [techName, setTechName] = useState('')
  const [techPhone, setTechPhone] = useState('')
  const [equipName, setEquipName] = useState('')
  const [equipLoc, setEquipLoc] = useState('')
  const [equipAsset, setEquipAsset] = useState('')
  const [message, setMessage] = useState('')
  const [demoLeads, setDemoLeads] = useState<DemoLead[]>([])
  const [leadsError, setLeadsError] = useState('')

  const [plantId, setPlantId] = useState('')
  const [plantName, setPlantName] = useState('')
  const [plantCity, setPlantCity] = useState('')
  const [plantState, setPlantState] = useState('')
  const [plantPoc, setPlantPoc] = useState('')
  const [plantPhone, setPlantPhone] = useState('')

  useEffect(() => {
    if (plantParam) {
      supabase
        .from('plants')
        .select('logo_url')
        .eq('id', plantParam)
        .maybeSingle()
        .then(({ data }) => {
          if (data?.logo_url) setLogoUrl(data.logo_url)
        })
    }
  }, [plantParam])

  useEffect(() => {
    fetch('/api/admin/session', { cache: 'no-store' })
      .then((response) => response.json())
      .then((session: { signedIn?: boolean; kind?: string; ownerSetUp?: boolean; setupNeeded?: boolean }) => {
        if (session.signedIn && session.kind === 'owner') return setScreen('console')
        if (session.setupNeeded) setLoginMessage('Admin sign-in is not set up yet. Run the admin sign-in SQL in Supabase.')
        setOwnerSetUp(session.ownerSetUp !== false)
        setScreen(session.ownerSetUp === false ? 'setup' : 'login')
      })
      .catch(() => setScreen('login'))
  }, [])

  /** A 401/403 means the owner session ended (12 hours, or the password changed). */
  function handleAuthFailure(status: number) {
    if (status !== 401 && status !== 403) return false
    setScreen('login')
    setLoginMessage('Your owner sign-in has ended. Sign in again.')
    return true
  }

  function applyPlants(result: Awaited<ReturnType<typeof api>>) {
    if (!result.ok) {
      if (!handleAuthFailure(result.status)) setMessage(result.data.error || 'Could not load the plants.')
      return
    }
    setPlants((result.data.plants as PlantRow[]) || [])
  }

  function applyTechs(result: Awaited<ReturnType<typeof api>>) {
    if (!result.ok) {
      if (!handleAuthFailure(result.status)) setTechs([])
      return
    }
    setTechs(((result.data.technicians as Tech[]) || []).map((t) => ({ id: t.id, name: t.name, phone: t.phone })))
  }

  const loadPlants = () => api('/api/admin/plants', { action: 'list' }).then(applyPlants)
  const loadTechs = () => api('/api/admin/plant', { plantId: plant, action: 'load' }).then(applyTechs)

  useEffect(() => {
    if (screen !== 'console') return
    api('/api/admin/plants', { action: 'list' }).then(applyPlants)
    fetch('/api/admin/demo-leads', { cache: 'no-store' })
      .then((response) => response.json().then((data) => ({ ok: response.ok, status: response.status, data })))
      .then((result) => {
        if (!result.ok) {
          if (!handleAuthFailure(result.status)) setLeadsError((result.data as { error?: string }).error || 'Could not load demo leads.')
          return
        }
        setLeadsError('')
        setDemoLeads(((result.data as { leads?: DemoLead[] }).leads) || [])
      })
      .catch(() => setLeadsError('Could not load demo leads.'))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen])

  useEffect(() => {
    if (screen !== 'console' || !plant) return
    api('/api/admin/plant', { plantId: plant, action: 'load' }).then(applyTechs)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen, plant])

  async function signIn(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setLoginMessage('')
    const result = await api('/api/admin/login', { mode: 'owner', password })
    setBusy(false)
    setPassword('')
    if (result.ok) return setScreen('console')
    if (result.data.needsSetup) {
      setOwnerSetUp(false)
      setScreen('setup')
    }
    setLoginMessage(result.data.error || 'Could not sign in.')
  }

  async function finishSetup(e: React.FormEvent) {
    e.preventDefault()
    setLoginMessage('')
    if (newPassword !== newPassword2) return setLoginMessage('The two passwords do not match.')
    setBusy(true)
    const result = await api('/api/admin/owner-setup', { code: setupCode, password: newPassword })
    setBusy(false)
    if (!result.ok) return setLoginMessage(result.data.error || 'Could not save the owner password.')
    setSetupCode('')
    setNewPassword('')
    setNewPassword2('')
    setScreen('console')
    setMessage('Owner password saved. You are signed in.')
  }

  async function signOut() {
    await api('/api/admin/logout', {})
    setScreen('login')
    setLoginMessage('Signed out.')
  }

  async function changeOwnerPassword(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword !== newPassword2) return setMessage('The two new passwords do not match.')
    const result = await api('/api/admin/password', { target: 'owner', currentPassword, password: newPassword })
    if (!result.ok && result.status === 403) return handleAuthFailure(result.status)
    setMessage(result.data.error || result.data.message || 'Saved.')
    if (result.ok) {
      setCurrentPassword('')
      setNewPassword('')
      setNewPassword2('')
    }
  }

  async function savePlantPassword(id: string) {
    const result = await api('/api/admin/password', { target: 'plant', plantId: id, password: plantPasswords[id] || '' })
    if (!result.ok && handleAuthFailure(result.status)) return
    setMessage(result.data.error || result.data.message || 'Saved.')
    if (result.ok) {
      setPlantPasswords((prev) => ({ ...prev, [id]: '' }))
      loadPlants()
    }
  }

  async function addTechnician(e: React.FormEvent) {
    e.preventDefault()
    // Same one-plant rule as tech signup, including the owner's multi-plant list (checked on the server).
    const result = await api('/api/admin/plant', { plantId: plant, action: 'addTechnician', name: techName, phone: techPhone })
    if (!result.ok && handleAuthFailure(result.status)) return
    setMessage(result.data.error || result.data.message || 'Technician added')
    if (result.ok) {
      setTechName('')
      setTechPhone('')
    }
    loadTechs()
  }

  async function deleteTech(id: string) {
    if (!confirm('Delete this technician? Their schedule is removed too.')) return
    const result = await api('/api/admin/plant', { plantId: plant, action: 'deleteTechnician', technicianId: id })
    if (!result.ok && handleAuthFailure(result.status)) return
    setMessage(result.data.error || result.data.message || 'Technician deleted')
    loadTechs()
  }

  async function addEquipment(e: React.FormEvent) {
    e.preventDefault()
    const result = await api('/api/admin/plant', { plantId: plant, action: 'addEquipment', name: equipName, location: equipLoc, assetCode: equipAsset })
    if (!result.ok && handleAuthFailure(result.status)) return
    setMessage(result.data.error || result.data.message || 'Equipment added')
    if (result.ok) {
      setEquipName('')
      setEquipLoc('')
      setEquipAsset('')
    }
  }

  async function addPlant(e: React.FormEvent) {
    e.preventDefault()
    const result = await api('/api/admin/plants', {
      action: 'create',
      id: plantId,
      name: plantName,
      city: plantCity,
      state: plantState,
      poc: plantPoc,
      phone: plantPhone,
    })
    if (!result.ok && handleAuthFailure(result.status)) return
    if (!result.ok) return setMessage(result.data.error || 'Could not add the plant.')
    setMessage(`Plant added. Now set an admin password for ${plantId} below.`)
    setPlants((result.data.plants as PlantRow[]) || [])
    setPlantId('')
    setPlantName('')
    setPlantCity('')
    setPlantState('')
    setPlantPoc('')
    setPlantPhone('')
  }

  if (screen === 'loading') return <div className="p-6 text-center">Loading...</div>

  if (screen === 'login' || screen === 'setup') {
    return (
      <div className="max-w-sm mx-auto p-8">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt="Logo" className="h-16 mx-auto mb-4" />
        <h1 className="text-xl font-bold mb-1 text-center">QRcall owner sign-in</h1>
        <p className="text-center text-sm text-gray-600 mb-4">
          Plant managers: use your plant&apos;s page, for example <span className="font-mono">qrcall.app/ppi/admin</span>
          {plantParam && (
            <>
              {' '}
              (<a className="underline" href={`/${encodeURIComponent(plantParam)}/admin`}>{plantParam} admin</a>)
            </>
          )}
          .
        </p>

        {screen === 'login' ? (
          <form onSubmit={signIn} className="space-y-3">
            <input
              type="password"
              className="w-full border p-2"
              placeholder="Owner password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button disabled={busy} className="w-full bg-blue-600 text-white py-2 rounded disabled:opacity-50">
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
            <button type="button" onClick={() => { setLoginMessage(''); setScreen('setup') }} className="w-full text-sm underline text-gray-600">
              First-time setup or forgot the owner password
            </button>
          </form>
        ) : (
          <form onSubmit={finishSetup} className="space-y-3">
            <p className="text-sm text-gray-700">
              {ownerSetUp ? 'Reset the owner password.' : 'Choose the owner password.'} In Supabase, open SQL Editor, run{' '}
              <span className="font-mono text-xs bg-gray-100 px-1">select public.qrcall_owner_setup_code();</span> and paste the
              code here. It works once, for 30 minutes.
            </p>
            <input
              className="w-full border p-2 font-mono"
              placeholder="Setup code"
              autoComplete="off"
              value={setupCode}
              onChange={(e) => setSetupCode(e.target.value)}
              required
            />
            <input
              type="password"
              className="w-full border p-2"
              placeholder="New owner password (10+ characters)"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <input
              type="password"
              className="w-full border p-2"
              placeholder="New owner password again"
              autoComplete="new-password"
              value={newPassword2}
              onChange={(e) => setNewPassword2(e.target.value)}
              required
            />
            <button disabled={busy} className="w-full bg-blue-600 text-white py-2 rounded disabled:opacity-50">
              {busy ? 'Saving…' : 'Save owner password'}
            </button>
            {ownerSetUp && (
              <button type="button" onClick={() => { setLoginMessage(''); setScreen('login') }} className="w-full text-sm underline text-gray-600">
                Back to sign-in
              </button>
            )}
          </form>
        )}
        {loginMessage && <p className="mt-3 text-sm text-red-700">{loginMessage}</p>}
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto p-4 space-y-8">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logoUrl} alt="Logo" className="h-12 mb-2" />
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Owner console</h1>
        <button type="button" onClick={signOut} className="border rounded px-3 py-1.5 text-sm">
          Sign out
        </button>
      </div>
      {message && <p className="text-sm text-green-700">{message}</p>}

      <div className="space-y-3 border p-4 rounded">
        <h2 className="font-semibold">Demo leads</h2>
        <p className="text-sm text-gray-600">
          People who tried the public demo at qrcall.app/QRcall and left a company or a mobile number.
          A number is stored only when they checked the follow-up box. You also get a text when they leave a number.
        </p>
        {leadsError && <p className="text-sm text-red-700">{leadsError}</p>}
        {demoLeads.length === 0 && !leadsError && <p className="text-sm text-gray-500">No demo leads yet.</p>}
        <ul className="space-y-3">
          {demoLeads.map((lead, index) => (
            <li key={`${lead.created_at}-${index}`} className="border-b pb-2 text-sm">
              <div className="font-medium">
                {lead.name || '—'}
                {lead.company ? ` · ${lead.company}` : ''}
              </div>
              <div className="text-gray-700">
                {lead.consented && lead.phone ? lead.phone : 'No number / no follow-up consent'}
              </div>
              <div className="text-gray-500">
                {lead.equipment_name || 'Demo machine'}
                {lead.location ? ` · ${lead.location}` : ''}
                {' · '}
                {formatLeadTime(lead.created_at)}
              </div>
              {lead.description && <div className="mt-1 text-gray-600">{lead.description}</div>}
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-3 border p-4 rounded">
        <h2 className="font-semibold">Plants and their admin passwords</h2>
        <p className="text-sm text-gray-600">
          Each plant has its own admin password for <span className="font-mono">qrcall.app/&lt;plant&gt;/admin</span>. Give it
          to that plant&apos;s manager in person. Setting a new one signs out anyone using the old one. At least 10 characters.
        </p>
        {plants.length === 0 && <p className="text-sm text-gray-500">No plants yet.</p>}
        <ul className="space-y-3">
          {plants.map((p) => (
            <li key={p.id} className="border-b pb-3 text-sm space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{p.name}</span> <span className="text-gray-500">({p.id})</span>{' '}
                  {p.hasPassword ? (
                    <span className="text-green-700">password set</span>
                  ) : (
                    <span className="text-red-700">no password yet</span>
                  )}
                </span>
                <a href={`/${encodeURIComponent(p.id)}/admin`} className="underline">
                  Open plant admin
                </a>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  autoComplete="new-password"
                  className="flex-1 border p-2"
                  placeholder={p.hasPassword ? 'New password for this plant' : 'Password for this plant'}
                  value={plantPasswords[p.id] || ''}
                  onChange={(e) => setPlantPasswords((prev) => ({ ...prev, [p.id]: e.target.value }))}
                />
                <button
                  type="button"
                  disabled={(plantPasswords[p.id] || '').length < 10}
                  onClick={() => savePlantPassword(p.id)}
                  className="bg-gray-800 text-white px-3 py-2 rounded disabled:opacity-50"
                >
                  {p.hasPassword ? 'Reset' : 'Set'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={addPlant} className="space-y-2 border p-4 rounded">
        <h2 className="font-semibold">Add Plant</h2>
        <input className="w-full border p-2" placeholder="Plant ID (e.g. ppi)" value={plantId} onChange={e => setPlantId(e.target.value)} required />
        <input className="w-full border p-2" placeholder="Plant Name" value={plantName} onChange={e => setPlantName(e.target.value)} required />
        <input className="w-full border p-2" placeholder="City" value={plantCity} onChange={e => setPlantCity(e.target.value)} />
        <input className="w-full border p-2" placeholder="State" value={plantState} onChange={e => setPlantState(e.target.value)} />
        <input className="w-full border p-2" placeholder="Point of Contact" value={plantPoc} onChange={e => setPlantPoc(e.target.value)} />
        <input className="w-full border p-2" placeholder="Phone" value={plantPhone} onChange={e => setPlantPhone(e.target.value)} />
        <button className="bg-blue-600 text-white px-4 py-2 rounded">Add Plant</button>
      </form>

      <MultiPlantPhones />

      <div className="border p-4 rounded space-y-2">
        <h2 className="font-semibold">Work on a plant</h2>
        <select className="w-full border p-2" value={plant} onChange={(e) => setPlant(e.target.value)}>
          {!plants.some((p) => p.id === plant) && <option value={plant}>{plant}</option>}
          {plants.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.id})
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500">
          Schedules, PINs and the plant logo are on that plant&apos;s{' '}
          <a href={`/${encodeURIComponent(plant)}/admin`} className="underline">admin page</a>. You stay signed in as the owner there.
        </p>
      </div>

      <div className="border p-4 rounded">
        <h2 className="font-semibold mb-2">Current Technicians — {plant}</h2>
        {techs.length === 0 && <p className="text-sm text-gray-500">None yet.</p>}
        <ul className="space-y-2">
          {techs.map(t => (
            <li key={t.id} className="flex justify-between items-center text-sm border-b pb-1">
              <span>{t.name} — {t.phone}<br /><span className="text-xs text-gray-500">{t.id}</span></span>
              <button onClick={() => deleteTech(t.id)} className="text-red-600 text-xs">Delete</button>
            </li>
          ))}
        </ul>
      </div>

      <form onSubmit={addTechnician} className="space-y-2 border p-4 rounded">
        <h2 className="font-semibold">Add Technician</h2>
        <p className="text-xs text-gray-500">Will be added to plant: {plant}</p>
        <input className="w-full border p-2" placeholder="Name" value={techName} onChange={e => setTechName(e.target.value)} required />
        <input className="w-full border p-2" placeholder="Phone (+1...)" value={techPhone} onChange={e => setTechPhone(e.target.value)} required />
        <button className="bg-blue-600 text-white px-4 py-2 rounded">Add Technician</button>
      </form>

      <form onSubmit={addEquipment} className="space-y-2 border p-4 rounded">
        <h2 className="font-semibold">Add Equipment</h2>
        <p className="text-xs text-gray-500">Will be added to plant: {plant}</p>
        <input className="w-full border p-2" placeholder="Equipment name" value={equipName} onChange={e => setEquipName(e.target.value)} required />
        <input className="w-full border p-2" placeholder="Location" value={equipLoc} onChange={e => setEquipLoc(e.target.value)} />
        <input className="w-full border p-2" placeholder="Asset code (optional)" value={equipAsset} onChange={e => setEquipAsset(e.target.value)} />
        <button className="bg-blue-600 text-white px-4 py-2 rounded">Add Equipment</button>
      </form>

      <form onSubmit={changeOwnerPassword} className="space-y-2 border p-4 rounded">
        <h2 className="font-semibold">Change owner password</h2>
        <input type="password" autoComplete="current-password" className="w-full border p-2" placeholder="Current owner password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
        <input type="password" autoComplete="new-password" className="w-full border p-2" placeholder="New owner password (10+ characters)" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
        <input type="password" autoComplete="new-password" className="w-full border p-2" placeholder="New owner password again" value={newPassword2} onChange={e => setNewPassword2(e.target.value)} required />
        <button className="bg-gray-800 text-white px-4 py-2 rounded">Change owner password</button>
      </form>
    </div>
  )
}

export default function AdminPage() {
  return (
    <Suspense fallback={<div className="p-6 text-center">Loading...</div>}>
      <AdminContent />
    </Suspense>
  )
}
