"use client"

import { useEffect, useState } from "react"
import { translateServerError, valueLabel } from "@/lib/i18n"
import { setLang, useLang } from "@/lib/i18n/use-lang"

type OpenCall = {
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

export function TechOnCall({
  plantId,
  call,
}: {
  plantId: string
  call: OpenCall
}) {
  const { lang, t } = useLang()
  const [techName, setTechName] = useState<string | null>(null)
  const [checking, setChecking] = useState(true)
  const [phone, setPhone] = useState("")
  const [pin, setPin] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState(call.status || "")
  const [workNotes, setWorkNotes] = useState(call.work_notes || "")
  const [askingNote, setAskingNote] = useState(call.status === "Needs More Work")
  const [note, setNote] = useState("")

  useEffect(() => {
    let ignore = false
    fetch(`/api/tech/session?plant=${encodeURIComponent(plantId)}`)
      .then((response) => response.json())
      .then((body: { signedIn?: boolean; name?: string }) => {
        if (ignore) return
        setTechName(body.signedIn && body.name ? body.name : null)
        setChecking(false)
      })
      .catch(() => {
        if (ignore) return
        setTechName(null)
        setChecking(false)
      })
    return () => {
      ignore = true
    }
  }, [plantId])

  async function signIn(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/tech/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, pin, plantId }),
      })
      const body = (await response.json()) as { name?: string; language?: string; error?: string }
      if (!response.ok || !body.name) {
        setError(translateServerError(lang, body.error, "tech.signInFailed"))
        return
      }
      // A technician who saved Spanish at signup gets Spanish on this phone. English is never
      // forced, because "en" is also what the signup form saved before it spoke Spanish.
      if (body.language === "es") setLang("es")
      setTechName(body.name)
      setPin("")
    } catch {
      setError(t("tech.signInFailed"))
    } finally {
      setBusy(false)
    }
  }

  async function signOut() {
    await fetch("/api/tech/logout", { method: "POST" })
    setTechName(null)
  }

  async function act(action: "arrived" | "needs_more" | "complete", extra?: string) {
    if (!call.id) return
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/tech/actions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ callId: call.id, action, note: extra }),
      })
      const body = (await response.json()) as { status?: string; error?: string }
      if (!response.ok || !body.status) {
        setError(translateServerError(lang, body.error, "tech.updateFailed"))
        return
      }
      setStatus(body.status)
      if (action === "needs_more" && extra) {
        setWorkNotes((current) => (current ? `${current}\n\n${extra}` : extra))
        setNote("")
      }
    } catch {
      setError(t("tech.updateFailed"))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">{t("tech.title")}</h1>
      <div className="bg-white border rounded p-4 space-y-2">
        <div>
          <strong>{call.equipment_name}</strong>
          {call.location ? ` — ${call.location}` : ""}
        </div>
        <div>
          {valueLabel(lang, "priority", call.priority)} • {valueLabel(lang, "status", status)}
        </div>
        {call.description ? <div>{call.description}</div> : null}
        {workNotes ? (
          <div className="text-sm whitespace-pre-wrap border-l-4 border-orange-500 pl-2">{workNotes}</div>
        ) : null}
        {call.submitter_name ? <div className="text-sm">{t("tech.submittedBy", { name: call.submitter_name })}</div> : null}
        {call.photo_url ? <img src={call.photo_url} alt={t("common.issuePhotoAlt")} className="mt-2 max-h-40 rounded" /> : null}

        {techName ? (
          <div className="space-y-3 pt-3">
            <p className="text-sm text-gray-700">
              {t("tech.signedIn")} {techName}
            </p>
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
            {(status === "Waiting" || status === "Open") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => act("arrived")}
                className="w-full bg-blue-600 text-white py-3 rounded font-medium disabled:opacity-50"
              >
                {busy ? t("tech.working") : t("tech.arrived")}
              </button>
            )}
            {(status === "Arrived" || status === "Needs More Work") && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAskingNote(true)}
                  className="w-full bg-orange-600 text-white py-3 rounded font-medium disabled:opacity-50"
                >
                  {t("tech.needsMore")}
                </button>
                {askingNote ? (
                  <>
                    <textarea
                      placeholder={t("tech.note")}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      className="w-full border rounded p-2"
                      rows={3}
                    />
                    <button
                      type="button"
                      disabled={busy || !note.trim()}
                      onClick={() => act("needs_more", note.trim())}
                      className="w-full bg-orange-700 text-white py-3 rounded font-medium disabled:opacity-50"
                    >
                      {t("tech.saveNote")}
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => act("complete")}
                  className="w-full bg-green-600 text-white py-3 rounded font-medium disabled:opacity-50"
                >
                  {busy ? t("tech.working") : t("tech.completed")}
                </button>
              </>
            )}
            <button type="button" onClick={signOut} className="text-sm text-gray-600 underline">
              {t("tech.notYou")}
            </button>
          </div>
        ) : (
          <div className="pt-3 space-y-3">
            <p className="text-sm text-gray-700">{t("tech.operator")}</p>
            {!checking && (
              <form onSubmit={signIn} className="border-t pt-3 space-y-2">
                <h2 className="font-semibold">{t("tech.heading")}</h2>
                <p className="text-sm text-gray-600">{t("tech.help")}</p>
                {error ? <p className="text-sm text-red-700">{error}</p> : null}
                <label className="block text-sm font-medium">
                  {t("tech.phone")}
                  <input
                    type="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="mt-1 w-full border rounded p-2"
                    autoComplete="tel"
                    required
                  />
                </label>
                <label className="block text-sm font-medium">
                  {t("tech.pin")}
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pin}
                    onChange={(event) => setPin(event.target.value)}
                    className="mt-1 w-full border rounded p-2"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-gray-800 text-white py-3 rounded font-medium disabled:opacity-50"
                >
                  {busy ? t("tech.working") : t("tech.continue")}
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
