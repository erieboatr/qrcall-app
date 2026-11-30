import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from "https://esm.sh/@supabase/supabase-js@2"

const supabase = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
)

const TELNYX_API_KEY = Deno.env.get("TELNYX_API_KEY")
const TELNYX_FROM_NUMBER = Deno.env.get("TELNYX_FROM_NUMBER")

const DEMO_PLANT_ID = "QRcall"

function formatTechAlertText(call: {
  plant_id?: string | null
  equipment_name?: string | null
  location?: string | null
  priority?: string | null
}, lead?: { name?: string | null; company?: string | null; phone?: string | null; consented?: boolean | null } | null) {
  const base = `Service Call: ${call.equipment_name || "Unknown"} at ${call.location || "Unknown location"}. Priority: ${call.priority || "Medium"}.`
  if (call.plant_id !== DEMO_PLANT_ID || !lead?.consented || !lead.phone) return base
  const parts = [lead.name?.trim(), lead.company?.trim(), String(lead.phone).trim()].filter(Boolean)
  if (parts.length === 0) return base
  return `${base} Demo lead: ${parts.join(", ")}`
}

serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 })
  }

  try {
    const payload = await req.json()
    const call = payload.record

    if (!call || call.status === "Completed") {
      return new Response(JSON.stringify({ skipped: true }), { status: 200 })
    }

    const now = new Date()
const eastern = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }))
const today = eastern.toISOString().slice(0, 10)
const dayOfWeek = eastern.getDay()
const currentTime = eastern.toTimeString().slice(0, 5)

    console.log("TODAY:", today)
    console.log("DAY OF WEEK:", dayOfWeek)
    console.log("CURRENT TIME:", currentTime)

    // Check overrides first
    const { data: overrideData } = await supabase
      .from("schedule_overrides")
      .select("technician_id, start_time, end_time, technicians(phone, name, active)")
      .eq("plant_id", call.plant_id)
      .eq("override_date", today)

    console.log("OVERRIDES:", JSON.stringify(overrideData))

    const offTechIds = new Set<string>()
    const onDutyTechs: { phone: string; name: string }[] = []

    if (overrideData) {
      for (const row of overrideData) {
        const tech = row.technicians as any
        if (!tech || !tech.active || !tech.phone) continue

        if (!row.start_time || !row.end_time) {
          offTechIds.add(row.technician_id)
        } else if (row.start_time <= currentTime && row.end_time >= currentTime) {
          onDutyTechs.push({ phone: tech.phone, name: tech.name })
        }
      }
    }

    // Weekly rules, excluding anyone marked OFF
    const { data: weeklyData } = await supabase
      .from("schedules")
      .select("technician_id, technicians(phone, name, active)")
      .eq("plant_id", call.plant_id)
      .eq("day_of_week", dayOfWeek)
      .lte("start_time", currentTime)
      .gte("end_time", currentTime)

    console.log("WEEKLY:", JSON.stringify(weeklyData))

    if (weeklyData) {
      for (const row of weeklyData) {
        if (offTechIds.has(row.technician_id)) continue
        const tech = row.technicians as any
        if (!tech || !tech.active || !tech.phone) continue
        if (!onDutyTechs.find(t => t.phone === tech.phone)) {
          onDutyTechs.push({ phone: tech.phone, name: tech.name })
        }
      }
    }

    console.log("ON DUTY TECHS:", JSON.stringify(onDutyTechs))

    if (onDutyTechs.length === 0) {
      return new Response(JSON.stringify({ message: "No one on duty" }), { status: 200 })
    }

    let lead: { name?: string | null; company?: string | null; phone?: string | null; consented?: boolean | null } | null = null
    if (call.plant_id === DEMO_PLANT_ID && call.id) {
      const { data } = await supabase
        .from("demo_leads")
        .select("name, company, phone, consented")
        .eq("service_call_id", call.id)
        .maybeSingle()
      lead = data ?? null
    }

    const message = formatTechAlertText(call, lead)

    const results = []

    for (const tech of onDutyTechs) {
      // Ensure phone is in +1 format
      let phone = tech.phone.replace(/\D/g, "")
      if (phone.length === 10) phone = "+1" + phone
      else if (phone.length === 11 && phone.startsWith("1")) phone = "+" + phone
      else if (!phone.startsWith("+")) phone = "+" + phone

      const res = await fetch("https://api.telnyx.com/v2/messages", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${TELNYX_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: TELNYX_FROM_NUMBER,
          to: phone,
          text: message,
        }),
      })

      const data = await res.json()
      results.push({ phone: tech.phone, name: tech.name, status: res.status, data })
    }

    console.log("SMS RESULTS:", JSON.stringify({ sent: results.length, results }))

    return new Response(JSON.stringify({ sent: results.length, results }), { status: 200 })
  } catch (err) {
    console.error(err)
    return new Response(JSON.stringify({ error: "Server error" }), { status: 500 })
  }
})
