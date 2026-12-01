'use client'

import { useMemo, useState } from 'react'
import { QrLabelPages } from '@/components/qr-label-pages'
import { FULL_PAGE_HINT, LABEL_FORMATS, labelFormat, ZEBRA_HINT, type LabelFormat, type LabelItem } from '@/lib/labels'

/** Pick a label size, tick machines, print. Only the labels print. */
export function QrLabelPrinter({
  plantId,
  plantName,
  items,
  initialFormat,
}: {
  plantId: string
  plantName: string
  items: LabelItem[]
  initialFormat: LabelFormat
}) {
  const [format, setFormat] = useState<LabelFormat>(initialFormat)
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.map((item) => item.id)))
  const spec = labelFormat(format)
  const chosen = useMemo(() => items.filter((item) => selected.has(item.id)), [items, selected])

  function pick(next: LabelFormat) {
    setFormat(next)
    const url = new URL(window.location.href)
    url.searchParams.set('format', next)
    window.history.replaceState(null, '', url.toString())
  }

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const count = chosen.length
  const unit = spec.onePerPage ? (spec.id === 'full-page' ? 'page' : 'label') : 'QR code'

  return (
    <div className="qr-printer mx-auto max-w-5xl bg-white p-6 text-gray-900 print:max-w-none print:p-0">
      <style>{`
        @page { ${spec.page} }
        @media print {
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          .no-print { display: none !important; }
          .qr-preview { margin: 0 !important; border: 0 !important; padding: 0 !important; gap: 0 !important; background: #fff !important; }
          .qr-preview .qr-page { outline: none !important; box-shadow: none !important; }
        }
        .qr-preview.qr-one-per-page .qr-labels { display: flex; flex-wrap: wrap; gap: 0.25in; }
        .qr-preview.qr-one-per-page .qr-page { outline: 1px dashed #9ca3af; }
        @media print { .qr-preview.qr-one-per-page .qr-labels { display: block; } }
      `}</style>

      <div className="no-print space-y-4">
        <p className="text-sm">
          <a href={`/${plantId}/admin`} className="text-red-700 underline">Back to {plantName} admin</a>
        </p>
        <h1 className="text-2xl font-bold">Print QR labels · {plantName}</h1>

        <div>
          <p className="mb-2 font-medium">1. Pick the size</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Label size">
            {LABEL_FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={format === f.id}
                onClick={() => pick(f.id)}
                className={`rounded border px-4 py-2 font-medium ${format === f.id ? 'border-red-700 bg-red-700 text-white' : 'border-gray-400 bg-white'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-gray-700">{spec.hint}</p>
          {spec.dpi === 203 && (
            <p className="mt-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm">{ZEBRA_HINT}</p>
          )}
          {spec.id === 'full-page' && (
            <p className="mt-2 rounded border border-amber-400 bg-amber-50 p-3 text-sm">{FULL_PAGE_HINT}</p>
          )}
        </div>

        <div>
          <p className="mb-2 font-medium">2. Pick the machines</p>
          {items.length === 0 ? (
            <p className="text-sm text-gray-700">This plant has no equipment yet. Add equipment first, then come back.</p>
          ) : (
            <>
              <div className="mb-2 flex gap-3 text-sm">
                <button type="button" className="underline" onClick={() => setSelected(new Set(items.map((i) => i.id)))}>Select all</button>
                <button type="button" className="underline" onClick={() => setSelected(new Set())}>Select none</button>
              </div>
              <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((item) => (
                  <label key={item.id} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={selected.has(item.id)} onChange={() => toggle(item.id)} />
                    <span>
                      {item.name}
                      {item.location ? <span className="text-gray-500"> · {item.location}</span> : null}
                      {item.assetCode ? <span className="text-gray-500"> · #{item.assetCode}</span> : null}
                    </span>
                  </label>
                ))}
              </div>
            </>
          )}
        </div>

        <div>
          <p className="mb-2 font-medium">3. Print</p>
          <button
            type="button"
            disabled={count === 0}
            onClick={() => window.print()}
            className="rounded bg-gray-900 px-6 py-2 font-medium text-white disabled:opacity-40"
          >
            Print {count} {unit}{count === 1 ? '' : 's'}
          </button>
        </div>

        <p className="text-sm text-gray-600">Preview:</p>
      </div>

      <div className={`qr-preview mt-2 ${spec.onePerPage ? 'qr-one-per-page' : ''}`}>
        <QrLabelPages items={chosen} spec={spec} />
      </div>
    </div>
  )
}
