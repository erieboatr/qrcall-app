import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  SETUP_CODE_MS,
  adminSessionCookie,
  clearAdminSessionCookie,
  hashPassword,
  isLocked,
  nextFailure,
  passwordProblem,
  sameOrigin,
  setupCodeMatches,
  signAdminSession,
  verifyAdminSession,
  verifyPassword,
  type AdminCheck,
  type AdminNeed,
  type AdminSession,
} from "./admin-auth"
import { readCookie } from "./tech-auth"
import { json } from "./tech-handlers"
import type { JoinResult } from "./tech-join"
import { cleanEquipmentInput, type EquipmentInput, type EquipmentRecord } from "./equipment"

export { SETUP_CODE_MS }

export class AdminSetupError extends Error {}

export type PasswordRecord = {
  hash: string | null
  sessionVersion: number
  failedAttempts: number
  lockedUntil: string | null
}

export type OwnerRecord = PasswordRecord & {
  setupCodeHash: string | null
  setupCodeExpiresAt: string | null
  /** Phase 2 (authenticator app). Always false for now. */
  totpEnabled: boolean
}

export type AdminTech = { id: string; name: string; phone: string; language: string | null; active: boolean | null }
export type AdminSchedule = {
  technician_id: string
  day_of_week: number
  start_time: string
  end_time: string
  plant_id: string
}
export type AdminOverride = {
  id?: string
  override_date: string
  technician_id: string
  start_time: string | null
  end_time: string | null
  plant_id: string
}
export type NewPlant = {
  id: string
  name: string
  city: string | null
  state: string | null
  poc: string | null
  phone: string | null
}

export type AdminDeps = {
  secret: string | null
  secureCookies: boolean
  now?: () => number
  // sign-in records
  getPlantAdmin: (plantId: string) => Promise<PasswordRecord | null>
  savePlantAdminFailure: (plantId: string, failedAttempts: number, lockedUntil: string | null) => Promise<void>
  setPlantPassword: (plantId: string, hash: string, sessionVersion: number) => Promise<void>
  getOwner: () => Promise<OwnerRecord | null>
  saveOwnerFailure: (failedAttempts: number, lockedUntil: string | null) => Promise<void>
  /** Saves the owner password. When `consumeSetupCodeHash` is given, only succeeds if that code is still unused. */
  setOwnerPassword: (hash: string, sessionVersion: number, consumeSetupCodeHash?: string) => Promise<boolean>
  // plants
  listPlants: () => Promise<{ id: string; name: string; hasPassword: boolean }[]>
  plantExists: (plantId: string) => Promise<boolean>
  createPlant: (plant: NewPlant) => Promise<string | null>
  // one plant's data
  listTechnicians: (plantId: string) => Promise<AdminTech[]>
  listSchedules: (plantId: string) => Promise<AdminSchedule[]>
  listOverrides: (plantId: string) => Promise<AdminOverride[]>
  getTechnicianPlant: (technicianId: string) => Promise<string | null>
  setTechnicianActive: (technicianId: string, active: boolean) => Promise<void>
  replaceSchedules: (plantId: string, rows: AdminSchedule[]) => Promise<void>
  saveOverride: (row: AdminOverride) => Promise<void>
  deleteTechnician: (technicianId: string) => Promise<void>
  // equipment (rows are always read and changed for one plant)
  listEquipment: (plantId: string) => Promise<EquipmentRecord[]>
  /** Returns "duplicate" when the plant already has that name + location + asset code. */
  addEquipment: (plantId: string, item: EquipmentInput) => Promise<"duplicate" | null>
  /** Returns "missing" when the id is not this plant's, "duplicate" as above. */
  updateEquipment: (plantId: string, id: string, item: EquipmentInput) => Promise<"missing" | "duplicate" | null>
  /** Returns false when the id is not this plant's. */
  deleteEquipment: (plantId: string, id: string) => Promise<boolean>
  joinTechnician: (plantId: string, name: string, phone: string) => Promise<JoinResult>
}

const DUPLICATE_EQUIPMENT = "This plant already has that equipment (same name, location and asset code)."
const PLANT_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/
/** Plant ids become web addresses, so they cannot reuse a page name. */
const RESERVED_PLANT_IDS = new Set([
  "about", "admin", "api", "board", "call", "completed", "contact", "install", "manifest",
  "missing", "plant-admin", "pricing", "privacy", "robots", "sitemap", "tech-signup", "terms",
])

export const ADMIN_SETUP_MESSAGE =
  "Admin sign-in is not set up yet. Run the admin sign-in SQL in Supabase, and make sure TECH_SESSION_SECRET and SUPABASE_SERVICE_ROLE_KEY are set in Vercel."
const BAD_PLANT_LOGIN = "That plant password is not valid."
const BAD_OWNER_LOGIN = "That owner password is not valid."
const LOCKED = "Too many attempts. Try again in 15 minutes."
const SIGN_IN_FIRST = "Please sign in to admin. (Sign-ins last 12 hours.)"

const nowOf = (deps: { now?: () => number }) => (deps.now ? deps.now() : Date.now())

async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const value = (await request.json()) as unknown
    if (!value || typeof value !== "object" || Array.isArray(value)) return null
    return value as Record<string, unknown>
  } catch {
    return null
  }
}

const str = (value: unknown) => (typeof value === "string" ? value : "")

function fail(error: unknown, label: string, fallback: string): Response {
  if (error instanceof AdminSetupError) return json({ error: ADMIN_SETUP_MESSAGE }, 503)
  console.error(label)
  return json({ error: fallback }, 500)
}

/**
 * The one place that decides "is this request from an admin allowed to do this?".
 * Owner sessions may do anything; plant sessions only their own plant.
 */
export async function checkAdmin(request: Request, deps: AdminDeps, need: AdminNeed): Promise<AdminCheck> {
  if (!deps.secret) return { ok: false, status: 503, error: ADMIN_SETUP_MESSAGE }
  if (!sameOrigin(request)) return { ok: false, status: 403, error: "That request came from another website." }
  const session = verifyAdminSession(readCookie(request.headers.get("cookie"), ADMIN_COOKIE), deps.secret, nowOf(deps))
  if (!session) return { ok: false, status: 401, error: SIGN_IN_FIRST }
  try {
    if (session.k === "owner") {
      const owner = await deps.getOwner()
      if (!owner?.hash || owner.sessionVersion !== session.sv) return { ok: false, status: 401, error: SIGN_IN_FIRST }
      return { ok: true, session }
    }
    if ("owner" in need) return { ok: false, status: 403, error: "Only the QRcall owner can do that." }
    if (need.plantId !== session.pid) {
      return { ok: false, status: 403, error: "You are signed in to a different plant. Sign out and sign in to this one." }
    }
    const record = await deps.getPlantAdmin(session.pid as string)
    if (!record?.hash || record.sessionVersion !== session.sv) return { ok: false, status: 401, error: SIGN_IN_FIRST }
    return { ok: true, session }
  } catch (error) {
    if (error instanceof AdminSetupError) return { ok: false, status: 503, error: ADMIN_SETUP_MESSAGE }
    console.error("admin check failed")
    return { ok: false, status: 500, error: "Could not check your admin sign-in." }
  }
}

function issue(deps: AdminDeps, session: Omit<AdminSession, "v" | "exp">, body: Record<string, unknown>): Response {
  const token = signAdminSession(
    { kind: session.k, plantId: session.pid, sessionVersion: session.sv, amr: session.amr },
    deps.secret as string,
    nowOf(deps) + ADMIN_SESSION_MS
  )
  return json({ ok: true, ...body }, 200, adminSessionCookie(token, deps.secureCookies))
}

/** POST /api/admin/login  { mode: "plant", plantId, password } | { mode: "owner", password } */
export async function handleAdminLogin(request: Request, deps: AdminDeps): Promise<Response> {
  const body = await readJson(request)
  if (!body) return json({ error: "Expected a JSON body." }, 400)
  if (!deps.secret) return json({ error: ADMIN_SETUP_MESSAGE }, 503)
  if (!sameOrigin(request)) return json({ error: "That request came from another website." }, 403)
  const password = str(body.password)
  const now = nowOf(deps)

  try {
    if (body.mode === "owner") {
      const owner = await deps.getOwner()
      if (!owner?.hash) {
        return json({ error: "The owner password has not been set up yet. Use first-time setup.", needsSetup: true }, 409)
      }
      if (isLocked(owner, now)) return json({ error: LOCKED }, 429)
      if (!(await verifyPassword(password, owner.hash))) {
        const next = nextFailure(owner, now)
        await deps.saveOwnerFailure(next.failedAttempts, next.lockedUntil)
        return json({ error: next.lockedUntil ? LOCKED : BAD_OWNER_LOGIN }, next.lockedUntil ? 429 : 401)
      }
      if (owner.failedAttempts || owner.lockedUntil) await deps.saveOwnerFailure(0, null)
      // Phase 2: if owner.totpEnabled, return { needsCode: true } here and finish sign-in
      // only after a valid authenticator code (amr: ["pwd", "totp"]).
      return issue(deps, { k: "owner", pid: null, sv: owner.sessionVersion, amr: ["pwd"] }, { kind: "owner" })
    }

    const plantId = str(body.plantId)
    if (!PLANT_RE.test(plantId)) return json({ error: "Unknown plant." }, 400)
    const record = await deps.getPlantAdmin(plantId)
    if (!record?.hash) {
      await verifyPassword(password, null)
      return json({ error: "This plant does not have an admin password yet. Ask the QRcall owner to set one." }, 401)
    }
    if (isLocked(record, now)) return json({ error: LOCKED }, 429)
    if (!(await verifyPassword(password, record.hash))) {
      const next = nextFailure(record, now)
      await deps.savePlantAdminFailure(plantId, next.failedAttempts, next.lockedUntil)
      return json({ error: next.lockedUntil ? LOCKED : BAD_PLANT_LOGIN }, next.lockedUntil ? 429 : 401)
    }
    if (record.failedAttempts || record.lockedUntil) await deps.savePlantAdminFailure(plantId, 0, null)
    return issue(deps, { k: "plant", pid: plantId, sv: record.sessionVersion, amr: ["pwd"] }, { kind: "plant", plantId })
  } catch (error) {
    return fail(error, "admin login failed", "Could not sign in.")
  }
}

export async function handleAdminLogout(_request: Request, deps: AdminDeps): Promise<Response> {
  return json({ ok: true }, 200, clearAdminSessionCookie(deps.secureCookies))
}

/** GET /api/admin/session -> who is signed in (never an error page). */
export async function handleAdminSession(request: Request, deps: AdminDeps): Promise<Response> {
  if (!deps.secret) return json({ signedIn: false, setupNeeded: true })
  const session = verifyAdminSession(readCookie(request.headers.get("cookie"), ADMIN_COOKIE), deps.secret, nowOf(deps))
  try {
    if (session) {
      const need: AdminNeed = session.k === "owner" ? { owner: true } : { plantId: session.pid as string }
      const check = await checkAdmin(request, deps, need)
      if (check.ok) return json({ signedIn: true, kind: session.k, plantId: session.pid })
    }
    const owner = await deps.getOwner()
    return json({ signedIn: false, ownerSetUp: Boolean(owner?.hash) })
  } catch (error) {
    if (error instanceof AdminSetupError) return json({ signedIn: false, setupNeeded: true })
    console.error("admin session failed")
    return json({ signedIn: false })
  }
}

/**
 * POST /api/admin/owner-setup  { code, password }
 * First-time setup (or "forgot owner password"): the code comes from running
 * `select public.qrcall_owner_setup_code();` in the Supabase SQL editor, which only
 * someone signed in to Supabase can do. The code works once, for 30 minutes.
 */
export async function handleOwnerSetup(request: Request, deps: AdminDeps): Promise<Response> {
  const body = await readJson(request)
  if (!body) return json({ error: "Expected a JSON body." }, 400)
  if (!deps.secret) return json({ error: ADMIN_SETUP_MESSAGE }, 503)
  if (!sameOrigin(request)) return json({ error: "That request came from another website." }, 403)
  const password = str(body.password)
  const problem = passwordProblem(password)
  if (problem) return json({ error: problem }, 400)
  const invalid = "That setup code is not valid or has expired. Make a new one in Supabase."

  try {
    const owner = await deps.getOwner()
    const now = nowOf(deps)
    if (
      !owner?.setupCodeHash ||
      !owner.setupCodeExpiresAt ||
      Date.parse(owner.setupCodeExpiresAt) <= now ||
      !setupCodeMatches(str(body.code), owner.setupCodeHash)
    ) {
      return json({ error: invalid }, 401)
    }
    const sessionVersion = owner.sessionVersion + 1
    const saved = await deps.setOwnerPassword(await hashPassword(password), sessionVersion, owner.setupCodeHash)
    if (!saved) return json({ error: invalid }, 401)
    return issue(deps, { k: "owner", pid: null, sv: sessionVersion, amr: ["pwd"] }, { kind: "owner" })
  } catch (error) {
    return fail(error, "owner setup failed", "Could not save the owner password.")
  }
}

/**
 * POST /api/admin/password
 *  - Owner: { target: "plant", plantId, password }  sets/resets a plant's admin password.
 *  - Owner: { target: "owner", currentPassword, password }  changes the owner password.
 *  - Plant admin: { target: "plant", plantId, currentPassword, password }  changes its own.
 * Changing a password signs out every other browser using the old one.
 */
export async function handleAdminPassword(request: Request, deps: AdminDeps): Promise<Response> {
  const body = await readJson(request)
  if (!body) return json({ error: "Expected a JSON body." }, 400)
  const password = str(body.password)
  const problem = passwordProblem(password)
  const now = nowOf(deps)

  if (body.target === "owner") {
    const check = await checkAdmin(request, deps, { owner: true })
    if (!check.ok) return json({ error: check.error }, check.status)
    if (problem) return json({ error: problem }, 400)
    try {
      const owner = await deps.getOwner()
      if (!owner?.hash) return json({ error: SIGN_IN_FIRST }, 401)
      if (isLocked(owner, now)) return json({ error: LOCKED }, 429)
      if (!(await verifyPassword(str(body.currentPassword), owner.hash))) {
        const next = nextFailure(owner, now)
        await deps.saveOwnerFailure(next.failedAttempts, next.lockedUntil)
        return json({ error: "Your current password is not right." }, 401)
      }
      const sessionVersion = owner.sessionVersion + 1
      await deps.setOwnerPassword(await hashPassword(password), sessionVersion)
      return issue(deps, { k: "owner", pid: null, sv: sessionVersion, amr: check.session.amr }, {
        message: "Owner password changed.",
      })
    } catch (error) {
      return fail(error, "owner password change failed", "Could not change the password.")
    }
  }

  const plantId = str(body.plantId)
  if (!PLANT_RE.test(plantId)) return json({ error: "Unknown plant." }, 400)
  const check = await checkAdmin(request, deps, { plantId })
  if (!check.ok) return json({ error: check.error }, check.status)
  if (problem) return json({ error: problem }, 400)

  try {
    if (!(await deps.plantExists(plantId))) return json({ error: "Unknown plant." }, 404)
    const record = await deps.getPlantAdmin(plantId)
    if (check.session.k === "plant") {
      if (!record?.hash) return json({ error: SIGN_IN_FIRST }, 401)
      if (isLocked(record, now)) return json({ error: LOCKED }, 429)
      if (!(await verifyPassword(str(body.currentPassword), record.hash))) {
        const next = nextFailure(record, now)
        await deps.savePlantAdminFailure(plantId, next.failedAttempts, next.lockedUntil)
        return json({ error: "Your current password is not right." }, 401)
      }
    }
    const sessionVersion = (record?.sessionVersion ?? 0) + 1
    await deps.setPlantPassword(plantId, await hashPassword(password), sessionVersion)
    const message = `Admin password saved for ${plantId}. Anyone signed in with the old password is signed out.`
    if (check.session.k === "plant") {
      return issue(deps, { k: "plant", pid: plantId, sv: sessionVersion, amr: check.session.amr }, { message })
    }
    return json({ ok: true, message })
  } catch (error) {
    return fail(error, "plant password save failed", "Could not save the password.")
  }
}

/** POST /api/admin/plants  owner only. { action: "list" } | { action: "create", plant fields } */
export async function handleAdminPlants(request: Request, deps: AdminDeps): Promise<Response> {
  const body = await readJson(request)
  if (!body) return json({ error: "Expected a JSON body." }, 400)
  const check = await checkAdmin(request, deps, { owner: true })
  if (!check.ok) return json({ error: check.error }, check.status)

  try {
    if (body.action === "create") {
      const id = str(body.id).trim()
      const name = str(body.name).trim().slice(0, 120)
      if (!PLANT_RE.test(id) || RESERVED_PLANT_IDS.has(id.toLowerCase())) {
        return json({ error: "Use a short plant ID with letters, numbers, dashes or dots (for example acme-toledo)." }, 400)
      }
      if (!name) return json({ error: "Enter the plant name." }, 400)
      const optional = (value: unknown) => str(value).trim().slice(0, 120) || null
      const problemText = await deps.createPlant({
        id,
        name,
        city: optional(body.city),
        state: optional(body.state),
        poc: optional(body.poc),
        phone: optional(body.phone),
      })
      if (problemText) return json({ error: problemText }, 400)
    } else if (body.action !== "list" && body.action !== undefined) {
      return json({ error: "Unknown action." }, 400)
    }
    return json({ ok: true, plants: await deps.listPlants() })
  } catch (error) {
    return fail(error, "admin plants failed", "Could not load the plants.")
  }
}

/**
 * POST /api/admin/plant  { plantId, action, ... }  everything a plant admin changes.
 * The plant comes from the request, but the session must be for that plant (or the owner).
 */
export async function handleAdminPlant(request: Request, deps: AdminDeps): Promise<Response> {
  const body = await readJson(request)
  if (!body) return json({ error: "Expected a JSON body." }, 400)
  const plantId = str(body.plantId)
  if (!PLANT_RE.test(plantId)) return json({ error: "Unknown plant." }, 400)
  const check = await checkAdmin(request, deps, { plantId })
  if (!check.ok) return json({ error: check.error }, check.status)

  const techHere = async (value: unknown) => {
    const id = str(value)
    return UUID_RE.test(id) && (await deps.getTechnicianPlant(id)) === plantId ? id : null
  }

  try {
    switch (body.action) {
      case "load": {
        const [technicians, schedules, overrides] = await Promise.all([
          deps.listTechnicians(plantId),
          deps.listSchedules(plantId),
          deps.listOverrides(plantId),
        ])
        return json({ ok: true, technicians, schedules, overrides })
      }
      case "setActive": {
        const id = await techHere(body.technicianId)
        if (!id || typeof body.active !== "boolean") return json({ error: "That technician is not at this plant." }, 404)
        await deps.setTechnicianActive(id, body.active)
        return json({ ok: true })
      }
      case "saveWeekly": {
        if (!Array.isArray(body.rules) || body.rules.length > 500) return json({ error: "Nothing to save." }, 400)
        const techs = new Set((await deps.listTechnicians(plantId)).map((t) => t.id))
        const rows: AdminSchedule[] = []
        for (const raw of body.rules as unknown[]) {
          const rule = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
          const id = str(rule.technicianId)
          const start = str(rule.start)
          const end = str(rule.end)
          const days = Array.isArray(rule.days) ? rule.days : []
          if (!techs.has(id)) return json({ error: "That technician is not at this plant." }, 404)
          if (!TIME_RE.test(start) || !TIME_RE.test(end)) return json({ error: "Enter start and end times." }, 400)
          for (const day of new Set(days)) {
            if (!Number.isInteger(day) || (day as number) < 0 || (day as number) > 6) {
              return json({ error: "Pick days Sunday to Saturday." }, 400)
            }
            rows.push({ plant_id: plantId, technician_id: id, day_of_week: day as number, start_time: start, end_time: end })
          }
        }
        await deps.replaceSchedules(plantId, rows)
        return json({ ok: true, message: "Weekly rules saved" })
      }
      case "saveOverride": {
        const id = await techHere(body.technicianId)
        if (!id) return json({ error: "That technician is not at this plant." }, 404)
        const date = str(body.date)
        const start = str(body.start)
        const end = str(body.end)
        if (!DATE_RE.test(date) || Number.isNaN(Date.parse(`${date}T12:00:00Z`))) return json({ error: "Pick a date." }, 400)
        const off = !start && !end
        if (!off && (!TIME_RE.test(start) || !TIME_RE.test(end))) return json({ error: "Enter start and end times." }, 400)
        await deps.saveOverride({
          plant_id: plantId,
          override_date: date,
          technician_id: id,
          start_time: off ? null : start,
          end_time: off ? null : end,
        })
        return json({ ok: true })
      }
      case "addTechnician": {
        const name = str(body.name).trim().slice(0, 80)
        const phone = str(body.phone).trim().slice(0, 40)
        if (!name || phone.replace(/\D/g, "").length < 10) return json({ error: "Enter a name and a 10-digit mobile number." }, 400)
        const result = await deps.joinTechnician(plantId, name, phone)
        if (!result.ok) return json({ error: result.message }, result.reason === "error" ? 500 : 409)
        return json({
          ok: true,
          message: result.multiPlant ? "Technician added (this number is approved for more than one plant)." : "Technician added",
        })
      }
      case "deleteTechnician": {
        const id = await techHere(body.technicianId)
        if (!id) return json({ error: "That technician is not at this plant." }, 404)
        await deps.deleteTechnician(id)
        return json({ ok: true, message: "Technician deleted" })
      }
      case "listEquipment": {
        return json({ ok: true, equipment: await deps.listEquipment(plantId) })
      }
      case "addEquipment": {
        const item = cleanEquipmentInput(body)
        if (!item.ok) return json({ error: item.error }, 400)
        if ((await deps.addEquipment(plantId, item.value)) === "duplicate") return json({ error: DUPLICATE_EQUIPMENT }, 409)
        return json({ ok: true, message: "Equipment added" })
      }
      case "updateEquipment": {
        const id = str(body.equipmentId)
        if (!UUID_RE.test(id)) return json({ error: "That equipment is not at this plant." }, 404)
        const item = cleanEquipmentInput(body)
        if (!item.ok) return json({ error: item.error }, 400)
        const result = await deps.updateEquipment(plantId, id, item.value)
        if (result === "missing") return json({ error: "That equipment is not at this plant." }, 404)
        if (result === "duplicate") return json({ error: DUPLICATE_EQUIPMENT }, 409)
        return json({ ok: true, message: "Equipment saved" })
      }
      case "deleteEquipment": {
        const id = str(body.equipmentId)
        if (!UUID_RE.test(id) || !(await deps.deleteEquipment(plantId, id))) {
          return json({ error: "That equipment is not at this plant." }, 404)
        }
        return json({ ok: true, message: "Equipment deleted" })
      }
      default:
        return json({ error: "Unknown action." }, 400)
    }
  } catch (error) {
    return fail(error, "admin plant action failed", "Could not save that change.")
  }
}
