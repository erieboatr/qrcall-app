"use client"

import { Suspense, useState, useEffect } from "react"
import { useParams } from "next/navigation"
import { createClient } from "@supabase/supabase-js"
import { PlantLogoUpload } from "@/components/plant-logo-upload"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

/** Calls the plant admin API. The admin sign-in cookie proves who is asking. */
async function adminApi<T = Record<string, unknown>>(
  path: string,
  body: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: T & { error?: string; message?: string } }> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    const data = (await response.json().catch(() => ({}))) as T & { error?: string; message?: string }
    return { ok: response.ok, status: response.status, data }
  } catch {
    return { ok: false, status: 0, data: { error: "Could not reach the server." } as T & { error?: string } }
  }
}

type Tech = {
  id: string
  name: string
  phone: string
  language: string
  active: boolean
}

type Equipment = {
  id: string
  name: string
  location: string | null
  asset_code: string | null
}

type EquipmentDraft = { name: string; location: string; assetCode: string }

const EMPTY_EQUIPMENT: EquipmentDraft = { name: "", location: "", assetCode: "" }

type ScheduleRow = {
  technician_id: string
  day_of_week: number
  start_time: string
  end_time: string
  plant_id: string
}

type Override = {
  id?: string
  override_date: string
  technician_id: string
  start_time: string | null
  end_time: string | null
  plant_id: string
}

function PlantAdmin() {
  const params = useParams()
  const plantId = (params.plant as string) || "ppi"

  const [unlocked, setUnlocked] = useState(false)
  const [checking, setChecking] = useState(true)
  const [signedInAs, setSignedInAs] = useState<"owner" | "plant" | null>(null)
  const [password, setPassword] = useState("")
  const [loginError, setLoginError] = useState("")
  const [loggingIn, setLoggingIn] = useState(false)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [newPassword2, setNewPassword2] = useState("")
  const [passwordMessage, setPasswordMessage] = useState("")
  const [plantName, setPlantName] = useState("")
  const [logoUrl, setLogoUrl] = useState("/logo.png")
  const [techs, setTechs] = useState<Tech[]>([])
  const [techSchedules, setTechSchedules] = useState<
    Record<string, { days: number[]; start: string; end: string }>
  >({})
  const [overrides, setOverrides] = useState<Override[]>([])
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const [currentMonth, setCurrentMonth] = useState(new Date())
  const [editingDay, setEditingDay] = useState<string | null>(null)
  const [pinDrafts, setPinDrafts] = useState<Record<string, string>>({})
  const [pinMessage, setPinMessage] = useState("")
  const [pinSaving, setPinSaving] = useState("")
  const [equipment, setEquipment] = useState<Equipment[]>([])
  const [newEquipment, setNewEquipment] = useState<EquipmentDraft>(EMPTY_EQUIPMENT)
  const [editingEquipment, setEditingEquipment] = useState<string | null>(null)
  const [equipmentDraft, setEquipmentDraft] = useState<EquipmentDraft>(EMPTY_EQUIPMENT)
  const [equipmentMessage, setEquipmentMessage] = useState("")
  const [equipmentFilter, setEquipmentFilter] = useState("")
  const [equipmentSaving, setEquipmentSaving] = useState(false)

  useEffect(() => {
    if (!plantId) return
    supabase
      .from("plants")
      .select("name, logo_url")
      .eq("id", plantId)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.name) setPlantName(data.name)
        if (data?.logo_url) setLogoUrl(data.logo_url)
      })
  }, [plantId])

  useEffect(() => {
    let cancelled = false
    fetch("/api/admin/session", { cache: "no-store" })
      .then((response) => response.json())
      .then((session: { signedIn?: boolean; kind?: "owner" | "plant"; plantId?: string | null }) => {
        if (cancelled) return
        if (session.signedIn && (session.kind === "owner" || session.plantId === plantId)) {
          setSignedInAs(session.kind ?? null)
          setUnlocked(true)
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setChecking(false)
      })
    return () => {
      cancelled = true
    }
  }, [plantId])

  useEffect(() => {
    if (unlocked) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unlocked, plantId])

  /** A 401 means the 12-hour sign-in ended (or the password changed): show the sign-in form. */
  function signedOut(status: number) {
    if (status !== 401) return false
    setUnlocked(false)
    setSignedInAs(null)
    setLoginError("Please sign in again. (Sign-ins last 12 hours.)")
    return true
  }

  async function load() {
    const result = await adminApi<{ technicians?: Tech[]; schedules?: ScheduleRow[]; overrides?: Override[] }>(
      "/api/admin/plant",
      { plantId, action: "load" }
    )
    if (!result.ok) {
      if (!signedOut(result.status)) setMessage(result.data.error || "Could not load this plant.")
      return
    }

    const techsList = result.data.technicians || []
    setTechs(techsList)

    const scheduleList = result.data.schedules || []

    const byTech: Record<string, { days: number[]; start: string; end: string }> = {}
    techsList.forEach((t) => {
      const rows = scheduleList.filter((s) => s.technician_id === t.id)
      if (rows.length > 0) {
        byTech[t.id] = {
          days: rows.map((r) => r.day_of_week).sort(),
          start: rows[0].start_time?.slice(0, 5) || "06:00",
          end: rows[0].end_time?.slice(0, 5) || "14:30",
        }
      } else {
        byTech[t.id] = { days: [], start: "06:00", end: "14:30" }
      }
    })
    setTechSchedules(byTech)

    setOverrides(result.data.overrides || [])
    loadEquipment()
  }

  async function loadEquipment() {
    const result = await adminApi<{ equipment?: Equipment[] }>("/api/admin/plant", { plantId, action: "listEquipment" })
    if (!result.ok) {
      if (!signedOut(result.status)) setEquipmentMessage(result.data.error || "Could not load equipment.")
      return
    }
    setEquipment(result.data.equipment || [])
  }

  async function equipmentAction(body: Record<string, unknown>): Promise<boolean> {
    setEquipmentSaving(true)
    setEquipmentMessage("")
    const result = await adminApi("/api/admin/plant", { plantId, ...body })
    setEquipmentSaving(false)
    if (!result.ok && signedOut(result.status)) return false
    setEquipmentMessage(result.data.error || result.data.message || (result.ok ? "Saved." : "Could not save."))
    if (result.ok) await loadEquipment()
    return result.ok
  }

  async function addEquipment(e: React.FormEvent) {
    e.preventDefault()
    if (await equipmentAction({ action: "addEquipment", ...newEquipment })) setNewEquipment(EMPTY_EQUIPMENT)
  }

  function startEditEquipment(item: Equipment) {
    setEditingEquipment(item.id)
    setEquipmentDraft({ name: item.name, location: item.location || "", assetCode: item.asset_code || "" })
    setEquipmentMessage("")
  }

  async function saveEquipment(e: React.FormEvent) {
    e.preventDefault()
    if (!editingEquipment) return
    if (await equipmentAction({ action: "updateEquipment", equipmentId: editingEquipment, ...equipmentDraft })) {
      setEditingEquipment(null)
    }
  }

  async function deleteEquipment(item: Equipment) {
    const label = [item.name, item.location, item.asset_code ? `#${item.asset_code}` : ""].filter(Boolean).join(" · ")
    if (!confirm(`Delete ${label}? Its past service calls are kept. Its printed QR label still opens the call form.`)) return
    await equipmentAction({ action: "deleteEquipment", equipmentId: item.id })
  }

  async function tryUnlock(e: React.FormEvent) {
    e.preventDefault()
    setLoggingIn(true)
    setLoginError("")
    const result = await adminApi<{ kind?: "owner" | "plant" }>("/api/admin/login", {
      mode: "plant",
      plantId,
      password,
    })
    setLoggingIn(false)
    setPassword("")
    if (!result.ok) {
      setLoginError(result.data.error || "Could not sign in.")
      return
    }
    setSignedInAs("plant")
    setUnlocked(true)
  }

  async function signOut() {
    await adminApi("/api/admin/logout", {})
    setUnlocked(false)
    setSignedInAs(null)
    setTechs([])
    setLoginError("")
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    setPasswordMessage("")
    if (newPassword !== newPassword2) {
      setPasswordMessage("The two new passwords do not match.")
      return
    }
    const result = await adminApi("/api/admin/password", {
      target: "plant",
      plantId,
      currentPassword,
      password: newPassword,
    })
    if (!result.ok && signedOut(result.status)) return
    setPasswordMessage(result.data.error || result.data.message || "Saved.")
    if (result.ok) {
      setCurrentPassword("")
      setNewPassword("")
      setNewPassword2("")
    }
  }

  function toggleDay(techId: string, day: number) {
    setTechSchedules((prev) => {
      const current = prev[techId] || { days: [], start: "06:00", end: "14:30" }
      const days = current.days.includes(day)
        ? current.days.filter((d) => d !== day)
        : [...current.days, day].sort()
      return { ...prev, [techId]: { ...current, days } }
    })
  }

  function updateTime(techId: string, field: "start" | "end", value: string) {
    setTechSchedules((prev) => {
      const current = prev[techId] || { days: [], start: "06:00", end: "14:30" }
      return { ...prev, [techId]: { ...current, [field]: value } }
    })
  }

  async function saveWeeklyRules() {
    setSaving(true)
    setMessage("")

    const rules = Object.entries(techSchedules).map(([technicianId, conf]) => ({
      technicianId,
      days: conf.days,
      start: conf.start,
      end: conf.end,
    }))

    const result = await adminApi("/api/admin/plant", { plantId, action: "saveWeekly", rules })
    setSaving(false)
    if (!result.ok && signedOut(result.status)) return
    setMessage(result.ok ? "Weekly rules saved" : result.data.error || "Could not save.")
    if (result.ok) load()
  }

  async function toggleTech(id: string, active: boolean) {
    const result = await adminApi("/api/admin/plant", { plantId, action: "setActive", technicianId: id, active: !active })
    if (!result.ok && signedOut(result.status)) return
    if (!result.ok) setMessage(result.data.error || "Could not save.")
    load()
  }

  async function saveTechPin(technicianId: string) {
    setPinSaving(technicianId)
    setPinMessage("")
    try {
      const response = await fetch("/api/tech/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plantId,
          technicianId,
          pin: pinDrafts[technicianId] || "",
        }),
      })
      const body = await response.json()
      if (!response.ok) {
        if (signedOut(response.status)) return
        setPinMessage(body.error || "Could not save that PIN.")
        return
      }
      setPinDrafts((prev) => ({ ...prev, [technicianId]: "" }))
      setPinMessage(body.message || "PIN saved.")
    } catch {
      setPinMessage("Could not save that PIN.")
    } finally {
      setPinSaving("")
    }
  }

  function getDaysInMonth(date: Date) {
    const year = date.getFullYear()
    const month = date.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    return { year, month, daysInMonth }
  }

  function getScheduleForDate(dateStr: string) {
    const date = new Date(dateStr + "T12:00:00")
    const dayOfWeek = date.getDay()

    const overrideMap = new Map<string, Override>()
    overrides
      .filter((o) => o.override_date === dateStr)
      .forEach((o) => overrideMap.set(o.technician_id, o))

    const result: { techId: string; start: string; end: string; isOverride: boolean }[] = []

    Object.entries(techSchedules).forEach(([techId, conf]) => {
      if (conf.days.includes(dayOfWeek)) {
        const override = overrideMap.get(techId)
        if (override) {
          if (override.start_time && override.end_time) {
            result.push({
              techId,
              start: override.start_time.slice(0, 5),
              end: override.end_time.slice(0, 5),
              isOverride: true,
            })
          }
        } else {
          result.push({
            techId,
            start: conf.start,
            end: conf.end,
            isOverride: false,
          })
        }
      }
    })

    overrideMap.forEach((override, techId) => {
      if (!result.find((r) => r.techId === techId) && override.start_time && override.end_time) {
        result.push({
          techId,
          start: override.start_time.slice(0, 5),
          end: override.end_time.slice(0, 5),
          isOverride: true,
        })
      }
    })

    return result
  }

  async function saveOverride(dateStr: string, techId: string, start: string, end: string) {
    const result = await adminApi("/api/admin/plant", {
      plantId,
      action: "saveOverride",
      date: dateStr,
      technicianId: techId,
      start,
      end,
    })
    if (!result.ok && signedOut(result.status)) return
    if (!result.ok) setMessage(result.data.error || "Could not save that day.")
    load()
  }

  async function removeOverride(dateStr: string, techId: string) {
    await saveOverride(dateStr, techId, "", "")
  }

  function formatDate(year: number, month: number, day: number) {
    return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  }

  function printSchedule() {
    window.print()
  }

  if (!unlocked) {
    return (
      <div className="max-w-sm mx-auto p-6 mt-20">
        <img src={logoUrl} alt="logo" className="h-12 mb-4" />
        <h1 className="text-xl font-bold mb-4">{plantName || plantId} Admin</h1>
        {checking ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : (
          <form onSubmit={tryUnlock} className="space-y-3">
            <label className="block text-sm text-gray-700" htmlFor="plant-admin-password">
              Plant admin password
            </label>
            <input
              id="plant-admin-password"
              type="password"
              placeholder="Password"
              autoComplete="current-password"
              className="w-full border rounded px-3 py-2"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <button disabled={loggingIn} className="w-full bg-blue-600 text-white py-2 rounded disabled:opacity-50">
              {loggingIn ? "Signing in…" : "Sign in"}
            </button>
            {loginError && <p className="text-sm text-red-700">{loginError}</p>}
            <p className="text-xs text-gray-500">
              Forgot the password? Ask the QRcall owner to reset it. Owner?{" "}
              <a href={`/admin?plant=${encodeURIComponent(plantId)}`} className="underline">
                Sign in here
              </a>
              .
            </p>
          </form>
        )}
      </div>
    )
  }

  const { year, month, daysInMonth } = getDaysInMonth(currentMonth)
  const monthName = currentMonth.toLocaleString("default", { month: "long", year: "numeric" })

  const weeks: { day: number; dateStr: string; dayName: string }[][] = []
  let currentWeek: { day: number; dateStr: string; dayName: string }[] = []
  const firstDayOfMonth = new Date(year, month, 1).getDay()

  for (let i = 0; i < firstDayOfMonth; i++) {
    currentWeek.push({ day: 0, dateStr: "", dayName: DAYS[i].slice(0, 3) })
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const date = new Date(year, month, day)
    const dateStr = formatDate(year, month, day)
    currentWeek.push({
      day,
      dateStr,
      dayName: DAYS[date.getDay()].slice(0, 3),
    })

    if (currentWeek.length === 7 || day === daysInMonth) {
      while (currentWeek.length < 7) {
        currentWeek.push({ day: 0, dateStr: "", dayName: "" })
      }
      weeks.push(currentWeek)
      currentWeek = []
    }
  }

  return (
    <div className="max-w-7xl mx-auto p-6 print:p-2">
      <style jsx global>{`
        @media print {
          @page {
            size: letter landscape;
            margin: 0.4in;
          }
          body * { visibility: hidden; }
          .print-area, .print-area * { visibility: visible; }
          .print-area { 
            position: absolute; 
            left: 0; 
            top: 0; 
            width: 100%; 
          }
          .no-print { display: none !important; }
          table { font-size: 10px; }
          th, td { padding: 2px 4px !important; }
        }
      `}</style>

      <div className="no-print">
        <img src={logoUrl} alt="logo" className="h-12 mb-4" />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold mb-1">{plantName} Admin</h1>
            <p className="text-gray-600 mb-6">Manage technicians, equipment and schedules.</p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <a href={`/${encodeURIComponent(plantId)}/admin/labels`} className="underline text-gray-600">
              Print QR labels
            </a>
            {signedInAs === "owner" && (
              <a href={`/admin?plant=${encodeURIComponent(plantId)}`} className="underline text-gray-600">
                Owner console
              </a>
            )}
            <button type="button" onClick={signOut} className="border rounded px-3 py-1.5">
              Sign out
            </button>
          </div>
        </div>

        <div className="mb-8 border rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold">Technicians</h2>
            <a
              href={`/tech-signup/sms?plant=${plantId}`}
              target="_blank"
              className="text-sm bg-green-600 text-white px-3 py-1.5 rounded hover:bg-green-700"
            >
              + Invite Technician
            </a>
          </div>
          {techs.length === 0 ? (
            <p className="text-sm text-gray-500">No technicians yet.</p>
          ) : (
            <div className="space-y-2">
              {techs.map((t) => (
                <div key={t.id} className="flex items-center justify-between text-sm border-b pb-2">
                  <div>
                    <span className="font-medium">{t.name}</span>
                    <span className="text-gray-500 ml-2">{t.phone}</span>
                    <span className="text-gray-400 ml-2">({t.language})</span>
                  </div>
                  <button
                    onClick={() => toggleTech(t.id, t.active)}
                    className={`text-xs px-2 py-1 rounded ${
                      t.active ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"
                    }`}
                  >
                    {t.active ? "Active" : "Inactive"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mb-8 border rounded-lg p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Equipment ({equipment.length})</h2>
            <a href={`/${encodeURIComponent(plantId)}/admin/labels`} className="text-sm underline text-gray-600">
              Print QR labels
            </a>
          </div>
          <p className="text-sm text-gray-600">
            Each machine gets its own QR label. The asset code is optional; it prints as #code on the label.
          </p>
          <form onSubmit={addEquipment} className="grid gap-2 sm:grid-cols-4">
            <input
              className="border rounded p-2 text-sm"
              placeholder="Equipment name"
              value={newEquipment.name}
              onChange={(e) => setNewEquipment((d) => ({ ...d, name: e.target.value }))}
              required
            />
            <input
              className="border rounded p-2 text-sm"
              placeholder="Location"
              value={newEquipment.location}
              onChange={(e) => setNewEquipment((d) => ({ ...d, location: e.target.value }))}
            />
            <input
              className="border rounded p-2 text-sm"
              placeholder="Asset code (optional)"
              value={newEquipment.assetCode}
              onChange={(e) => setNewEquipment((d) => ({ ...d, assetCode: e.target.value }))}
            />
            <button disabled={equipmentSaving} className="bg-green-600 text-white px-3 py-2 rounded text-sm disabled:opacity-50">
              + Add equipment
            </button>
          </form>
          {equipmentMessage && <p className="text-sm text-gray-700">{equipmentMessage}</p>}
          {equipment.length > 8 && (
            <input
              className="w-full border rounded p-2 text-sm"
              placeholder="Search equipment"
              value={equipmentFilter}
              onChange={(e) => setEquipmentFilter(e.target.value)}
            />
          )}
          {equipment.length === 0 ? (
            <p className="text-sm text-gray-500">No equipment yet.</p>
          ) : (
            <div className="max-h-[28rem] overflow-y-auto divide-y border rounded">
              {equipment
                .filter((item) => {
                  const q = equipmentFilter.trim().toLowerCase()
                  if (!q) return true
                  return [item.name, item.location, item.asset_code].some((v) => (v || "").toLowerCase().includes(q))
                })
                .map((item) =>
                  editingEquipment === item.id ? (
                    <form key={item.id} onSubmit={saveEquipment} className="grid gap-2 p-2 sm:grid-cols-5 bg-gray-50">
                      <input
                        className="border rounded p-2 text-sm sm:col-span-2"
                        aria-label="Equipment name"
                        value={equipmentDraft.name}
                        onChange={(e) => setEquipmentDraft((d) => ({ ...d, name: e.target.value }))}
                        required
                      />
                      <input
                        className="border rounded p-2 text-sm"
                        aria-label="Location"
                        placeholder="Location"
                        value={equipmentDraft.location}
                        onChange={(e) => setEquipmentDraft((d) => ({ ...d, location: e.target.value }))}
                      />
                      <input
                        className="border rounded p-2 text-sm"
                        aria-label="Asset code"
                        placeholder="Asset code"
                        value={equipmentDraft.assetCode}
                        onChange={(e) => setEquipmentDraft((d) => ({ ...d, assetCode: e.target.value }))}
                      />
                      <div className="flex gap-2">
                        <button disabled={equipmentSaving} className="bg-gray-800 text-white px-3 py-2 rounded text-sm disabled:opacity-50">
                          Save
                        </button>
                        <button type="button" onClick={() => setEditingEquipment(null)} className="border px-3 py-2 rounded text-sm">
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div key={item.id} className="flex items-center justify-between gap-2 p-2 text-sm">
                      <div className="min-w-0">
                        <span className="font-medium">{item.name}</span>
                        {item.location && <span className="text-gray-500 ml-2">{item.location}</span>}
                        {item.asset_code && <span className="text-gray-500 ml-2">#{item.asset_code}</span>}
                      </div>
                      <div className="flex gap-2 shrink-0">
                        <button type="button" onClick={() => startEditEquipment(item)} className="text-xs border rounded px-2 py-1">
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteEquipment(item)}
                          className="text-xs border border-red-300 text-red-700 rounded px-2 py-1"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                )}
            </div>
          )}
        </div>

        <PlantLogoUpload
          plantId={plantId}
          logoUrl={logoUrl}
          hasLogo={logoUrl !== "/logo.png"}
          onChanged={(url) => setLogoUrl(url || "/logo.png")}
        />

        <div className="mb-8 border rounded-lg p-4 space-y-3">
          <h2 className="font-semibold">Technician PINs</h2>
          <p className="text-sm text-gray-600">
            Give each technician a PIN and tell them in person. On the machine QR page they enter the mobile number they signed up with and this PIN. That phone remembers them.
          </p>
          {techs.filter((t) => t.active).map((tech) => (
            <div key={tech.id} className="flex items-center gap-2">
              <span className="text-sm w-32">{tech.name}</span>
              <input
                inputMode="numeric"
                autoComplete="off"
                placeholder="4–6 digit PIN"
                value={pinDrafts[tech.id] || ""}
                onChange={(e) => setPinDrafts((prev) => ({ ...prev, [tech.id]: e.target.value }))}
                className="border rounded p-2 text-sm flex-1"
              />
              <button
                type="button"
                disabled={pinSaving === tech.id}
                onClick={() => saveTechPin(tech.id)}
                className="bg-gray-800 text-white px-3 py-2 rounded text-sm disabled:opacity-50"
              >
                {pinSaving === tech.id ? "Saving…" : "Save PIN"}
              </button>
            </div>
          ))}
          {pinMessage && <p className="text-sm text-gray-700">{pinMessage}</p>}
        </div>

        {signedInAs === "plant" && (
          <form onSubmit={changePassword} className="mb-8 border rounded-lg p-4 space-y-3">
            <h2 className="font-semibold">Change plant admin password</h2>
            <p className="text-sm text-gray-600">
              At least 10 characters. Anyone else signed in with the old password is signed out.
            </p>
            <input
              type="password"
              autoComplete="current-password"
              placeholder="Current password"
              className="w-full border rounded p-2"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password"
              className="w-full border rounded p-2"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password again"
              className="w-full border rounded p-2"
              value={newPassword2}
              onChange={(e) => setNewPassword2(e.target.value)}
              required
            />
            <button className="bg-gray-800 text-white px-3 py-2 rounded text-sm">Change password</button>
            {passwordMessage && <p className="text-sm text-gray-700">{passwordMessage}</p>}
          </form>
        )}

        <div className="border rounded-lg p-4 mb-6">
          <h2 className="font-semibold mb-1">Weekly Rules (Normal Pattern)</h2>
          <p className="text-sm text-gray-500 mb-4">
            Set the usual days and hours. These are used when generating the month.
          </p>
          <div className="space-y-6">
            {techs.filter((t) => t.active).map((tech) => {
              const conf = techSchedules[tech.id] || { days: [], start: "06:00", end: "14:30" }
              return (
                <div key={tech.id} className="border rounded-lg p-4 bg-gray-50">
                  <div className="font-medium text-lg mb-3">{tech.name}</div>
                  <div className="flex flex-wrap gap-2 mb-3">
                    {DAYS.map((dayName, dayIndex) => {
                      const checked = conf.days.includes(dayIndex)
                      return (
                        <label
                          key={dayIndex}
                          className={`flex items-center gap-1.5 px-3 py-1.5 rounded border cursor-pointer text-sm ${
                            checked
                              ? "bg-blue-600 text-white border-blue-600"
                              : "bg-white border-gray-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={checked}
                            onChange={() => toggleDay(tech.id, dayIndex)}
                          />
                          {dayName.slice(0, 3)}
                        </label>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="text-sm text-gray-600">Hours:</label>
                    <input
                      type="time"
                      className="border rounded px-2 py-1"
                      value={conf.start}
                      onChange={(e) => updateTime(tech.id, "start", e.target.value)}
                    />
                    <span className="text-gray-500">to</span>
                    <input
                      type="time"
                      className="border rounded px-2 py-1"
                      value={conf.end}
                      onChange={(e) => updateTime(tech.id, "end", e.target.value)}
                    />
                  </div>
                </div>
              )
            })}
          </div>
          <button
            onClick={saveWeeklyRules}
            disabled={saving}
            className="mt-4 bg-blue-600 text-white px-6 py-2 rounded font-medium disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Weekly Rules"}
          </button>
          {message && <p className="mt-2 text-sm">{message}</p>}
        </div>
      </div>

      <div className="print-area">
        <div className="flex items-center justify-between mb-4 no-print">
          <h2 className="font-semibold text-xl">{monthName}</h2>
          <div className="flex gap-2">
            <button
              onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
              className="px-3 py-1 border rounded"
            >
              ← Prev
            </button>
            <button
              onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
              className="px-3 py-1 border rounded"
            >
              Next →
            </button>
            <button onClick={printSchedule} className="px-3 py-1 bg-gray-800 text-white rounded">
              Print
            </button>
          </div>
        </div>

        <div className="hidden print:block text-center mb-6">
          <h1 className="text-2xl font-bold">{plantName} — {monthName}</h1>
        </div>

        {weeks.map((week, weekIndex) => (
          <div key={weekIndex} className="mb-8 overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr>
                  <th className="border p-2 bg-gray-100 text-left min-w-[140px] sticky left-0 bg-white">Name</th>
                  {week.map((d, i) => (
                    <th key={i} className="border p-2 bg-gray-100 text-center min-w-[80px]">
                      {d.day > 0 ? (
                        <>
                          <div className="font-semibold">{d.day}</div>
                          <div className="text-xs text-gray-500">{d.dayName}</div>
                        </>
                      ) : (
                        <span className="text-gray-300">—</span>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {techs.filter(t => t.active).map((tech) => (
                  <tr key={tech.id}>
                    <td className="border p-2 font-medium sticky left-0 bg-white">{tech.name}</td>
                    {week.map((d, i) => {
                      if (d.day === 0) {
                        return <td key={i} className="border bg-gray-50" />
                      }

                      const shifts = getScheduleForDate(d.dateStr).filter(s => s.techId === tech.id)
                      const shift = shifts[0]
                      const isEditing = editingDay === `${d.dateStr}-${tech.id}`

                      return (
                        <td
                          key={i}
                          className="border p-1 text-center cursor-pointer relative"
                          onClick={() => setEditingDay(isEditing ? null : `${d.dateStr}-${tech.id}`)}
                        >
                          {shift ? (
                            <div className="text-xs leading-tight">
                              {shift.start}<br />{shift.end}
                            </div>
                          ) : (
                            <span className="text-gray-400 text-xs">OFF</span>
                          )}

                          {isEditing && (
                            <div className="absolute z-20 mt-1 left-0 bg-white border shadow-lg p-3 rounded no-print" style={{ minWidth: "180px" }}>
                              <div className="text-xs font-semibold mb-2">
                                {tech.name}<br />{d.dateStr}
                              </div>
                              <div className="flex flex-col gap-2">
                                <input
                                  type="time"
                                  defaultValue={shift?.start || "08:00"}
                                  className="border rounded px-1 text-xs"
                                  id={`edit-start-${tech.id}-${d.day}`}
                                />
                                <input
                                  type="time"
                                  defaultValue={shift?.end || "16:00"}
                                  className="border rounded px-1 text-xs"
                                  id={`edit-end-${tech.id}-${d.day}`}
                                />
                                <button
                                  className="bg-blue-600 text-white text-xs px-2 py-1 rounded"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    const start = (document.getElementById(`edit-start-${tech.id}-${d.day}`) as HTMLInputElement)?.value
                                    const end = (document.getElementById(`edit-end-${tech.id}-${d.day}`) as HTMLInputElement)?.value
                                    if (start && end) {
                                      saveOverride(d.dateStr, tech.id, start, end)
                                      setEditingDay(null)
                                    }
                                  }}
                                >
                                  Save
                                </button>
                                <button
                                  className="bg-red-100 text-red-700 text-xs px-2 py-1 rounded"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    removeOverride(d.dateStr, tech.id)
                                    setEditingDay(null)
                                  }}
                                >
                                  Mark OFF
                                </button>
                                <button
                                  className="text-xs text-gray-500"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setEditingDay(null)
                                  }}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function PlantAdminPage() {
  return (
    <Suspense fallback={<div className="p-6">Loading…</div>}>
      <PlantAdmin />
    </Suspense>
  )
}