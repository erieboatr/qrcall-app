import type { SupabaseClient } from "@supabase/supabase-js"
import { DEMO_CALL_MAX_AGE_MS, type DemoSubmitDeps } from "./demo"
import { DEMO_PLANT_ID } from "./plants"
import { createAdminClient } from "./tech-deps"

function check(error: { message?: string } | null) {
  if (error) throw new Error(error.message)
}

export function allowDemoPhotoUrl(url: string): boolean {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL
  if (!base) return false
  try {
    const parsed = new URL(url)
    const origin = new URL(base).origin
    return parsed.origin === origin && parsed.pathname.includes("/call-photos/")
  } catch {
    return false
  }
}

export function productionDemoDeps(): DemoSubmitDeps | null {
  const client = createAdminClient()
  if (!client) return null
  const db = (): SupabaseClient => client
  return {
    allowPhotoUrl: allowDemoPhotoUrl,
    async countRecentFromIp(ipHash, sinceIso) {
      const { count, error } = await db()
        .from("demo_submit_log")
        .select("id", { count: "exact", head: true })
        .eq("ip_hash", ipHash)
        .gte("created_at", sinceIso)
      check(error)
      return count ?? 0
    },
    async countFromIpToday(ipHash, sinceIso) {
      const { count, error } = await db()
        .from("demo_submit_log")
        .select("id", { count: "exact", head: true })
        .eq("ip_hash", ipHash)
        .gte("created_at", sinceIso)
      check(error)
      return count ?? 0
    },
    async countGlobalToday(sinceIso) {
      const { count, error } = await db()
        .from("demo_submit_log")
        .select("id", { count: "exact", head: true })
        .gte("created_at", sinceIso)
      check(error)
      return count ?? 0
    },
    async logSubmit(ipHash) {
      const { error } = await db().from("demo_submit_log").insert({ ip_hash: ipHash })
      check(error)
    },
    async insertLead(row) {
      const { error } = await db().from("demo_leads").insert({
        service_call_id: row.serviceCallId,
        name: row.name,
        company: row.company,
        phone: row.phone,
        consented: row.consented,
        equipment_name: row.equipmentName,
        location: row.location,
        description: row.description,
      })
      check(error)
    },
    async insertCall(row) {
      const { error } = await db().from("service_calls").insert({
        id: row.id,
        plant_id: row.plantId,
        equipment_name: row.equipmentName,
        location: row.location,
        priority: row.priority,
        description: row.description,
        photo_url: row.photoUrl,
        language: row.language,
        submitter_name: row.submitterName,
        status: "Waiting",
      })
      check(error)
    },
    async clearOldDemoCalls() {
      await clearOldDemoCalls(db())
    },
  }
}

/** Completes open demo-plant calls older than one hour. Never touches any other plant. */
export async function clearOldDemoCalls(client: SupabaseClient): Promise<number> {
  const cutoff = new Date(Date.now() - DEMO_CALL_MAX_AGE_MS).toISOString()
  const now = new Date().toISOString()
  const { data: rows, error: findError } = await client
    .from("service_calls")
    .select("id, work_notes")
    .eq("plant_id", DEMO_PLANT_ID)
    .in("status", ["Open", "Waiting", "Arrived", "Needs More Work"])
    .lt("submitted_at", cutoff)
  check(findError)
  const list = rows ?? []
  if (list.length === 0) return 0
  for (const row of list) {
    const notes = typeof row.work_notes === "string" ? row.work_notes.trim() : ""
    const { error } = await client
      .from("service_calls")
      .update({
        status: "Completed",
        completed_at: now,
        updated_at: now,
        work_notes: notes || "Demo call auto-cleared after one hour.",
      })
      .eq("id", row.id)
      .eq("plant_id", DEMO_PLANT_ID)
    check(error)
  }
  return list.length
}

export async function listDemoLeads(client: SupabaseClient, limit = 50) {
  const { data, error } = await client
    .from("demo_leads")
    .select("name, company, phone, consented, equipment_name, location, description, created_at")
    .order("created_at", { ascending: false })
    .limit(limit)
  check(error)
  return data ?? []
}
