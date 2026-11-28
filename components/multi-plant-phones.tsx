'use client'

import { useState } from 'react'

type Row = { phone_key: string; label: string | null; display: string }

/**
 * Owner screen: mobile numbers allowed to be a technician at more than one plant.
 * Everyone else can be at one plant only.
 */
export default function MultiPlantPhones() {
  const [secret, setSecret] = useState('')
  const [phone, setPhone] = useState('')
  const [label, setLabel] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  async function send(action: 'list' | 'add' | 'remove', extra: Record<string, string> = {}) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/owner/multi-plant-phones', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminSecret: secret, action, ...extra }),
      })
      const body = await response.json()
      if (!response.ok) {
        setMessage(body.error || 'Something went wrong.')
        return false
      }
      setRows(body.phones || [])
      return true
    } catch {
      setMessage('Could not reach the server.')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault()
    if (await send('add', { phone, label })) {
      setMessage('Approved. This number can now sign up at another plant with that plant’s signup link.')
      setPhone('')
      setLabel('')
    }
  }

  async function remove(row: Row) {
    if (!confirm(`Remove ${row.display}${row.label ? ` (${row.label})` : ''} from the list?`)) return
    if (await send('remove', { phone: row.phone_key })) {
      setMessage('Removed. Plants this number already belongs to keep it; it just cannot join any more.')
    }
  }

  return (
    <div className="space-y-3 border p-4 rounded">
      <h2 className="font-semibold">Numbers allowed at more than one plant</h2>
      <p className="text-sm text-gray-600">
        Normally a mobile number can be a technician at only one plant. Numbers on this list (for example, yours, or a tech who covers two sites) can sign up at more than one plant. Each plant gets its own copy of that technician with its own schedule and PIN, and the other plants are not changed.
      </p>
      <input
        type="password"
        value={secret}
        onChange={(e) => setSecret(e.target.value)}
        placeholder="TECH_SESSION_SECRET"
        className="w-full border p-2"
        autoComplete="off"
      />
      <button
        type="button"
        disabled={!secret || busy}
        onClick={() => send('list')}
        className="bg-gray-800 text-white px-4 py-2 rounded disabled:opacity-50"
      >
        {rows ? 'Refresh list' : 'Show list'}
      </button>

      {rows && (
        <>
          {rows.length === 0 && <p className="text-sm text-gray-500">No numbers yet. Everyone is limited to one plant.</p>}
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.phone_key} className="flex justify-between items-center text-sm border-b pb-1">
                <span>
                  {row.display}
                  {row.label && <span className="text-gray-500"> — {row.label}</span>}
                </span>
                <button type="button" disabled={busy} onClick={() => remove(row)} className="text-red-600 text-xs">
                  Remove
                </button>
              </li>
            ))}
          </ul>
          <form onSubmit={add} className="space-y-2">
            <input
              className="w-full border p-2"
              placeholder="Mobile number"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
            <input
              className="w-full border p-2"
              placeholder="Who is this? (optional, e.g. Robert – owner)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <button disabled={busy} className="bg-blue-600 text-white px-4 py-2 rounded disabled:opacity-50">
              Approve number
            </button>
          </form>
        </>
      )}
      {message && <p className="text-sm text-gray-700">{message}</p>}
    </div>
  )
}
