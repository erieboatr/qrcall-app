'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { LanguageToggle } from '@/components/language-toggle'
import { formatDateTime, valueLabel } from '@/lib/i18n'
import { useLang } from '@/lib/i18n/use-lang'

type Call = {
  id: string
  equipment_name: string
  location: string
  priority: string
  description: string
  status: string
  submitted_at: string
  arrived_at?: string
  completed_at?: string
  photo_url?: string
  completed_by_name?: string | null
  arrived_by_name?: string | null
  work_notes?: string | null
}

export default function CompletedPage() {
  const { lang, t } = useLang()
  const [calls, setCalls] = useState<Call[]>([])

  useEffect(() => {
    let ignore = false
    supabase
      .from('service_calls')
      .select('*')
      .eq('status', 'Completed')
      .order('completed_at', { ascending: false })
      .then(({ data }) => {
        if (!ignore && data) setCalls(data)
      })
    return () => { ignore = true }
  }, [])

  function formatTime(iso?: string) {
    if (!iso) return '—'
    return formatDateTime(lang, iso)
  }

  return (
    <div className="p-4">
      <div className="flex justify-end mb-2">
        <LanguageToggle />
      </div>
      <h1 className="text-2xl font-bold mb-4">{t('completed.title')}</h1>
      <div className="space-y-3">
        {calls.map((call) => (
          <div key={call.id} className="p-4 rounded bg-gray-200">
            <div className="font-bold">{call.equipment_name} — {call.location}</div>
            <div className="text-sm">{valueLabel(lang, 'priority', call.priority)} • {valueLabel(lang, 'status', 'Completed')}</div>
            <div className="mt-1">{call.description}</div>
            <div className="text-xs mt-2 text-gray-700">
              {t('board.submitted')} {formatTime(call.submitted_at)}<br />
              {t('board.arrived')} {formatTime(call.arrived_at)}{call.arrived_by_name ? ` · ${call.arrived_by_name}` : ""}<br />
              {t('completed.completedAt')} {formatTime(call.completed_at)}{call.completed_by_name ? ` · ${call.completed_by_name}` : ""}
            </div>
            {call.work_notes && (
              <div className="text-sm mt-2 whitespace-pre-wrap">{call.work_notes}</div>
            )}
            {call.photo_url && <img src={call.photo_url} alt={t('common.issuePhotoAlt')} className="mt-2 max-h-40 rounded" />}
          </div>
        ))}
        {calls.length === 0 && <p className="text-gray-600">{t('completed.none')}</p>}
      </div>
    </div>
  )
}
