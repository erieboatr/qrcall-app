"use client"

import { Suspense, useEffect, useState } from "react"
import { createClient } from "@supabase/supabase-js"
import { useSearchParams } from "next/navigation"
import { LanguageToggle } from "@/components/language-toggle"
import { LoadingText } from "@/components/loading-text"
import { formatDateTime, valueLabel } from "@/lib/i18n"
import { useLang } from "@/lib/i18n/use-lang"

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

type Call = {
  id: string
  equipment_name: string
  location: string
  priority: string
  description: string
  status: string
  submitted_at: string
  arrived_at?: string
  updated_at?: string
  photo_url?: string
  plant_id?: string
  submitter_name?: string
  work_notes?: string | null
  arrived_by_name?: string | null
  completed_by_name?: string | null
  asset_code?: string | null
}

function technicianName(row: {
  technicians?: { name?: string | null } | { name?: string | null }[] | null
}) {
  const technicians = row.technicians
  if (!technicians) return undefined
  if (Array.isArray(technicians)) return technicians[0]?.name ?? undefined
  return technicians.name ?? undefined
}

function BoardContent() {
  const searchParams = useSearchParams()
  const { lang, t } = useLang()
  const plant = searchParams.get("plant") || "QRcall"
  const [calls, setCalls] = useState<Call[]>([])
  const [onDuty, setOnDuty] = useState<string[]>([])
  const [logoUrl, setLogoUrl] = useState("/logo.png")

  useEffect(() => {
    async function loadLogo() {
      const { data } = await supabase
        .from("plants")
        .select("logo_url")
        .eq("id", plant)
        .maybeSingle()
      if (data?.logo_url) setLogoUrl(data.logo_url)
    }

    async function loadCalls() {
      let query = supabase
        .from("service_calls")
        .select("*")
        .in("status", ["Waiting", "Arrived", "Needs More Work"])
        .order("submitted_at", { ascending: false })

      if (plant) {
        query = query.eq("plant_id", plant)
      }

      const { data } = await query
      setCalls(data || [])
    }

    async function loadOnDuty() {
      const now = new Date()
      const eastern = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
      const today = eastern.toISOString().slice(0, 10)
      const dayOfWeek = eastern.getDay()
      const currentTime = eastern.toTimeString().slice(0, 5)

      const { data: overrideData } = await supabase
        .from("schedule_overrides")
        .select("technician_id, start_time, end_time, technicians(name)")
        .eq("plant_id", plant)
        .eq("override_date", today)

      const offTechIds = new Set<string>()
      const onDutyFromOverride: string[] = []

      if (overrideData) {
        for (const row of overrideData) {
          if (!row.start_time || !row.end_time) {
            offTechIds.add(row.technician_id)
          } else if (row.start_time <= currentTime && row.end_time >= currentTime) {
            const name = technicianName(row)
            if (name) onDutyFromOverride.push(name)
          }
        }
      }

      const { data: weeklyData } = await supabase
        .from("schedules")
        .select("technician_id, technicians(name)")
        .eq("plant_id", plant)
        .eq("day_of_week", dayOfWeek)
        .lte("start_time", currentTime)
        .gte("end_time", currentTime)

      const weeklyNames: string[] = []
      if (weeklyData) {
        for (const row of weeklyData) {
          if (!offTechIds.has(row.technician_id)) {
            const name = technicianName(row)
            if (name) weeklyNames.push(name)
          }
        }
      }

      const allNames = [...new Set([...onDutyFromOverride, ...weeklyNames])]
      setOnDuty(allNames)
    }

    loadLogo()
    loadCalls()
    loadOnDuty()

    const channel = supabase
      .channel("board-updates")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "service_calls" },
        () => {
          loadCalls()
          loadOnDuty()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [plant])

  const priorityColor = (priority: string) => {
    switch (priority) {
      case "Critical": return "bg-red-600"
      case "High": return "bg-orange-500"
      case "Medium": return "bg-yellow-500"
      case "Low": return "bg-green-600"
      default: return "bg-gray-500"
    }
  }

  return (
    <div className="min-h-screen bg-gray-900 text-white p-6">
      <div className="flex items-center justify-between mb-8">
        <img src={logoUrl} alt={t("common.logoAlt")} className="h-16 object-contain" />
        <div className="text-right">
          <div className="mb-2 flex justify-end">
            <LanguageToggle className="text-white border-gray-500" />
          </div>
          <h1 className="text-4xl font-bold">{t("board.title")}</h1>
          <p className="text-xl text-gray-300">{t("board.plant", { plant })}</p>
          <p className="text-lg text-gray-400">
            {t("board.onDuty", { names: onDuty.length > 0 ? onDuty.join(", ") : t("board.nobodyScheduled") })}
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {calls.length === 0 && (
          <div className="text-center text-3xl text-gray-400 py-20">
            {t("board.noCalls")}
          </div>
        )}

        {calls.map((call) => (
          <div
            key={call.id}
            className="flex items-stretch gap-6 bg-gray-800 rounded-xl p-5 shadow-lg"
          >
            <div className={`w-3 rounded ${priorityColor(call.priority)}`} />

            <div className="flex-1">
              <div className="text-3xl font-bold">{call.equipment_name}</div>
              <div className="text-xl text-gray-300">
                {call.location}
                {call.asset_code ? <span className="ml-2">#{call.asset_code}</span> : null}
              </div>
              <div className="text-lg mt-1 font-semibold">
                {valueLabel(lang, "priority", call.priority)} • {valueLabel(lang, "status", call.status)}
              </div>

              {call.description && !(call.status === "Needs More Work" && !call.work_notes) && (
                <div className="mt-2 text-gray-300">{call.description}</div>
              )}

              {((call.work_notes && call.work_notes.trim()) ||
                (call.status === "Needs More Work" && call.description && !call.work_notes)) && (
                <div className="mt-3 p-4 bg-orange-900/60 border-l-4 border-orange-500 rounded-r-lg">
                  <div className="text-sm font-bold text-orange-300 uppercase tracking-wide">
                    {t("board.needsAdditional")}
                  </div>
                  <div className="mt-1 text-white text-lg whitespace-pre-wrap">
                    {call.work_notes?.trim() || call.description}
                  </div>
                  {call.updated_at && (
                    <div className="text-xs text-orange-200 mt-2">
                      {t("board.updated", { time: formatDateTime(lang, call.updated_at) })}
                    </div>
                  )}
                </div>
              )}

              {call.photo_url && (
                <div className="mt-3">
                  <a href={call.photo_url} target="_blank" rel="noopener noreferrer">
                    <img
                      src={call.photo_url}
                      alt={t("board.photoAlt")}
                      className="max-h-40 rounded border border-gray-600 hover:opacity-90"
                    />
                  </a>
                  <div className="text-xs text-gray-400 mt-1">{t("board.enlarge")}</div>
                </div>
              )}

              {call.submitter_name && (
                <div className="text-sm mt-2 text-gray-400">
                  {t("board.submittedBy", { name: call.submitter_name })}
                </div>
              )}
            </div>

            <div className="text-right text-base text-gray-300 min-w-[220px]">
              <div>
                <span className="text-gray-400">{t("board.submitted")}</span><br />
                {call.submitted_at ? formatDateTime(lang, call.submitted_at) : "—"}
              </div>
              {call.arrived_at && (
                <div className="mt-2">
                  <span className="text-gray-400">{t("board.arrived")}</span><br />
                  {formatDateTime(lang, call.arrived_at)}
                  {call.arrived_by_name ? ` · ${call.arrived_by_name}` : ""}
                </div>
              )}
              {call.status === "Needs More Work" && call.updated_at && (
                <div className="mt-2">
                  <span className="text-gray-400">{t("board.moreWork")}</span><br />
                  {formatDateTime(lang, call.updated_at)}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function BoardPage() {
  return (
    <Suspense fallback={<LoadingText messageKey="board.loading" className="min-h-screen bg-gray-900 text-white flex items-center justify-center text-2xl" />}>
      <BoardContent />
    </Suspense>
  )
}