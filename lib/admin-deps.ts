import type { SupabaseClient } from "@supabase/supabase-js"
import { checkAdmin, AdminSetupError, type AdminDeps, type AdminOverride, type AdminSchedule, type AdminTech } from "./admin-handlers"
import type { AdminGate } from "./admin-auth"
import { createAdminClient } from "./tech-deps"
import { joinPlant, supabaseJoinDb } from "./tech-join"
import { missingAssetCodeColumn } from "./equipment"

type DbError = { message?: string; code?: string } | null

function check(error: DbError) {
  if (!error) return
  const text = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase()
  if (
    text.includes("plant_admins") ||
    text.includes("owner_account") ||
    text.includes("42p01") ||
    text.includes("schema cache")
  ) {
    throw new AdminSetupError(error.message)
  }
  throw new Error(error.message)
}

const num = (value: unknown, fallback = 0) => (typeof value === "number" ? value : fallback)
const text = (value: unknown) => (typeof value === "string" ? value : null)

/** Real database wiring for admin sign-in and plant admin changes (server only, service role). */
export function productionAdminDeps(): AdminDeps {
  const client = createAdminClient()
  const db = (): SupabaseClient => {
    if (!client) throw new AdminSetupError("SUPABASE_SERVICE_ROLE_KEY missing")
    return client
  }
  const stamp = () => new Date().toISOString()

  return {
    secret: process.env.TECH_SESSION_SECRET || null,
    secureCookies: process.env.NODE_ENV === "production",

    async getPlantAdmin(plantId) {
      const { data, error } = await db()
        .from("plant_admins")
        .select("password_hash, session_version, failed_attempts, locked_until")
        .eq("plant_id", plantId)
        .maybeSingle()
      check(error)
      if (!data) return null
      const row = data as Record<string, unknown>
      return {
        hash: text(row.password_hash),
        sessionVersion: num(row.session_version, 1),
        failedAttempts: num(row.failed_attempts),
        lockedUntil: text(row.locked_until),
      }
    },
    async savePlantAdminFailure(plantId, failedAttempts, lockedUntil) {
      const { error } = await db()
        .from("plant_admins")
        .update({ failed_attempts: failedAttempts, locked_until: lockedUntil, updated_at: stamp() })
        .eq("plant_id", plantId)
      check(error)
    },
    async setPlantPassword(plantId, hash, sessionVersion) {
      const { error } = await db().from("plant_admins").upsert(
        {
          plant_id: plantId,
          password_hash: hash,
          session_version: sessionVersion,
          failed_attempts: 0,
          locked_until: null,
          updated_at: stamp(),
        },
        { onConflict: "plant_id" }
      )
      check(error)
    },
    async getOwner() {
      const { data, error } = await db()
        .from("owner_account")
        .select("password_hash, session_version, failed_attempts, locked_until, setup_code_hash, setup_code_expires_at, totp_enabled")
        .eq("id", true)
        .maybeSingle()
      check(error)
      if (!data) return null
      const row = data as Record<string, unknown>
      return {
        hash: text(row.password_hash),
        sessionVersion: num(row.session_version, 1),
        failedAttempts: num(row.failed_attempts),
        lockedUntil: text(row.locked_until),
        setupCodeHash: text(row.setup_code_hash),
        setupCodeExpiresAt: text(row.setup_code_expires_at),
        totpEnabled: row.totp_enabled === true,
      }
    },
    async saveOwnerFailure(failedAttempts, lockedUntil) {
      const { error } = await db()
        .from("owner_account")
        .update({ failed_attempts: failedAttempts, locked_until: lockedUntil, updated_at: stamp() })
        .eq("id", true)
      check(error)
    },
    async setOwnerPassword(hash, sessionVersion, consumeSetupCodeHash) {
      let query = db()
        .from("owner_account")
        .update({
          password_hash: hash,
          session_version: sessionVersion,
          failed_attempts: 0,
          locked_until: null,
          setup_code_hash: null,
          setup_code_expires_at: null,
          updated_at: stamp(),
        })
        .eq("id", true)
      // Only one browser can use a setup code, even if two try at the same moment.
      if (consumeSetupCodeHash) query = query.eq("setup_code_hash", consumeSetupCodeHash)
      const { data, error } = await query.select("id")
      check(error)
      return Array.isArray(data) && data.length === 1
    },

    async listPlants() {
      const [{ data: plants, error }, { data: admins, error: adminError }] = await Promise.all([
        db().from("plants").select("id, name").order("name"),
        db().from("plant_admins").select("plant_id, password_hash"),
      ])
      check(error)
      check(adminError)
      const withPassword = new Set(
        (admins ?? []).filter((a) => typeof a.password_hash === "string" && a.password_hash).map((a) => a.plant_id as string)
      )
      return (plants ?? []).map((p) => ({ id: p.id as string, name: (p.name as string) || p.id, hasPassword: withPassword.has(p.id) }))
    },
    async plantExists(plantId) {
      const { data, error } = await db().from("plants").select("id").eq("id", plantId).maybeSingle()
      check(error)
      return Boolean(data)
    },
    async createPlant(plant) {
      const { error } = await db().from("plants").insert(plant)
      if (error?.code === "23505") return "A plant with that ID already exists."
      check(error)
      return null
    },

    async listTechnicians(plantId) {
      const { data, error } = await db()
        .from("technicians")
        .select("id, name, phone, language, active")
        .eq("plant_id", plantId)
        .order("name")
      check(error)
      return (data ?? []) as AdminTech[]
    },
    async listSchedules(plantId) {
      const { data, error } = await db()
        .from("schedules")
        .select("technician_id, day_of_week, start_time, end_time, plant_id")
        .eq("plant_id", plantId)
      check(error)
      return (data ?? []) as AdminSchedule[]
    },
    async listOverrides(plantId) {
      const { data, error } = await db()
        .from("schedule_overrides")
        .select("id, override_date, technician_id, start_time, end_time, plant_id")
        .eq("plant_id", plantId)
      check(error)
      return (data ?? []) as AdminOverride[]
    },
    async getTechnicianPlant(technicianId) {
      const { data, error } = await db().from("technicians").select("plant_id").eq("id", technicianId).maybeSingle()
      check(error)
      return data ? text((data as Record<string, unknown>).plant_id) : null
    },
    async setTechnicianActive(technicianId, active) {
      const { error } = await db().from("technicians").update({ active }).eq("id", technicianId)
      check(error)
    },
    async replaceSchedules(plantId, rows) {
      // Same as the page did before: clear this plant's weekly rules, then save the new set.
      const { error } = await db().from("schedules").delete().eq("plant_id", plantId)
      check(error)
      if (rows.length === 0) return
      const { error: insertError } = await db().from("schedules").insert(rows)
      check(insertError)
    },
    async saveOverride(row) {
      const { error } = await db()
        .from("schedule_overrides")
        .upsert(row, { onConflict: "plant_id,override_date,technician_id" })
      check(error)
    },
    async deleteTechnician(technicianId) {
      // Schedules point at the technician without ON DELETE CASCADE, so clear them first.
      for (const table of ["schedules", "schedule_overrides"]) {
        const { error } = await db().from(table).delete().eq("technician_id", technicianId)
        check(error)
      }
      const { error } = await db().from("technicians").delete().eq("id", technicianId)
      check(error)
    },
    async listEquipment(plantId) {
      const read = (columns: string) =>
        db()
          .from("equipment")
          .select(columns)
          .eq("plant_id", plantId)
          .order("location", { ascending: true, nullsFirst: false })
          .order("name", { ascending: true })
      let { data, error } = await read("id, name, location, asset_code")
      // Before the asset-code SQL is run the column is missing: still list the machines.
      if (error && missingAssetCodeColumn(error)) ({ data, error } = await read("id, name, location"))
      check(error)
      return ((data ?? []) as unknown as Record<string, unknown>[]).map((row) => ({
        id: row.id as string,
        name: (row.name as string) || "",
        location: text(row.location),
        asset_code: text(row.asset_code),
      }))
    },
    async addEquipment(plantId, item) {
      const { error } = await db().from("equipment").insert({ ...item, plant_id: plantId })
      if (error?.code === "23505") return "duplicate"
      check(error)
      return null
    },
    async updateEquipment(plantId, id, item) {
      const { data, error } = await db().from("equipment").update(item).eq("id", id).eq("plant_id", plantId).select("id")
      if (error?.code === "23505") return "duplicate"
      check(error)
      return Array.isArray(data) && data.length === 1 ? null : "missing"
    },
    async deleteEquipment(plantId, id) {
      const { data, error } = await db().from("equipment").delete().eq("id", id).eq("plant_id", plantId).select("id")
      check(error)
      return Array.isArray(data) && data.length === 1
    },
    async joinTechnician(plantId, name, phone) {
      return joinPlant(supabaseJoinDb(db()), { name, phone, plantId, addOnly: true })
    },
  }
}

/** The admin check used by the PIN, logo and multi-plant routes. */
export function productionAdminGate(): AdminGate {
  const deps = productionAdminDeps()
  return (request, need) => checkAdmin(request, deps, need)
}
