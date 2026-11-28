"use client"

import { useEffect, useRef, useState } from "react"

/**
 * Plant admin: upload, preview or remove the plant logo.
 * Saved through /api/plant/logo, which checks the same TECH_SESSION_SECRET as Technician PINs.
 */
export function PlantLogoUpload({
  plantId,
  logoUrl,
  hasLogo,
  secret,
  onSecretChange,
  onChanged,
}: {
  plantId: string
  logoUrl: string
  hasLogo: boolean
  secret: string
  onSecretChange: (value: string) => void
  onChanged: (url: string | null) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState("")
  const [failed, setFailed] = useState(false)
  const [iconKey, setIconKey] = useState(0)
  const fileInput = useRef<HTMLInputElement>(null)

  const previewRef = useRef<string | null>(null)

  function choose(next: File | null) {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    previewRef.current = next ? URL.createObjectURL(next) : null
    setPreview(previewRef.current)
    setFile(next)
    setMessage("")
  }

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current)
    }
  }, [])

  async function send(action: "upload" | "remove") {
    setBusy(true)
    setMessage("")
    setFailed(false)
    try {
      const form = new FormData()
      form.set("action", action)
      form.set("plantId", plantId)
      form.set("adminSecret", secret)
      if (action === "upload" && file) form.set("file", file)
      const response = await fetch("/api/plant/logo", { method: "POST", body: form })
      const body = (await response.json()) as { error?: string; message?: string; logoUrl?: string | null }
      if (!response.ok) {
        setFailed(true)
        setMessage(body.error || "Could not save the logo.")
        return
      }
      setMessage(body.message || "Saved.")
      choose(null)
      if (fileInput.current) fileInput.current.value = ""
      setIconKey((value) => value + 1)
      onChanged(body.logoUrl ?? null)
    } catch {
      setFailed(true)
      setMessage("Could not save the logo.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mb-8 border rounded-lg p-4 space-y-3">
      <h2 className="font-semibold">Plant logo</h2>
      <p className="text-sm text-gray-600">
        Shows on your plant pages and on techs&apos; phone app icon. Use a PNG or JPG, 2 MB or less. A square or wide logo
        both work. Techs who already put QRcall on their phone must remove the icon and add it again to see a new logo.
      </p>

      <div className="flex flex-wrap items-start gap-6">
        <div>
          <p className="text-xs text-gray-500 mb-1">{file ? "New logo (not saved yet)" : "Current logo"}</p>
          <div className="flex h-24 w-40 items-center justify-center rounded border bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview || logoUrl} alt="Plant logo" className="max-h-full max-w-full object-contain" />
          </div>
        </div>
        <div>
          <p className="text-xs text-gray-500 mb-1">Phone app icon</p>
          {hasLogo && !file ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={iconKey}
              src={`/${encodeURIComponent(plantId)}/icon/192.png?preview=${iconKey}&u=${encodeURIComponent(logoUrl)}`}
              alt="Phone app icon preview"
              className="h-24 w-24 rounded-2xl border"
            />
          ) : (
            <p className="flex h-24 w-24 items-center justify-center rounded-2xl border bg-gray-50 p-2 text-center text-xs text-gray-500">
              {file ? "Shows after you save" : "QRcall icon"}
            </p>
          )}
        </div>
      </div>

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg"
        onChange={(event) => choose(event.target.files?.[0] ?? null)}
        className="block w-full text-sm"
      />
      <input
        type="password"
        value={secret}
        onChange={(event) => onSecretChange(event.target.value)}
        placeholder="TECH_SESSION_SECRET"
        className="w-full border rounded p-2"
        autoComplete="off"
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || !file || !secret}
          onClick={() => send("upload")}
          className="bg-gray-800 text-white px-3 py-2 rounded text-sm disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save logo"}
        </button>
        {hasLogo && (
          <button
            type="button"
            disabled={busy || !secret}
            onClick={() => {
              if (window.confirm("Remove this plant's logo? QRcall's logo will be used instead.")) send("remove")
            }}
            className="border border-gray-400 text-gray-800 px-3 py-2 rounded text-sm disabled:opacity-50"
          >
            Remove logo
          </button>
        )}
      </div>
      {message && <p className={`text-sm ${failed ? "text-red-700" : "text-green-700"}`}>{message}</p>}
    </div>
  )
}
