import assert from "node:assert/strict"
import crypto from "node:crypto"
import { readFileSync, readdirSync } from "node:fs"
import test from "node:test"
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_MS,
  hashPassword,
  hashSetupCode,
  passwordProblem,
  sameOrigin,
  setupCodeMatches,
  signAdminSession,
  verifyAdminSession,
  verifyPassword,
} from "../lib/admin-auth"
import {
  checkAdmin,
  handleAdminLogin,
  handleAdminPassword,
  handleAdminPlant,
  handleAdminPlants,
  handleAdminSession,
  handleOwnerSetup,
  type AdminDeps,
  type AdminSchedule,
  type OwnerRecord,
  type PasswordRecord,
} from "../lib/admin-handlers"
import { signSession, verifySession } from "../lib/tech-auth"
import type { EquipmentInput, EquipmentRecord } from "../lib/equipment"

const SECRET = "test-session-secret"
const TECH_PPI = "11111111-1111-4111-8111-111111111111"
const TECH_ACME = "22222222-2222-4222-8222-222222222222"
const EQUIP_ACME = "33333333-3333-4333-8333-333333333333"
const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")

// ---------- in-memory fake database ----------

function fakeDeps(options: { secret?: string | null; now?: number } = {}) {
  let now = options.now ?? Date.parse("2026-12-01T12:00:00Z")
  const plantAdmins = new Map<string, PasswordRecord>()
  const owner: OwnerRecord = {
    hash: null,
    sessionVersion: 1,
    failedAttempts: 0,
    lockedUntil: null,
    setupCodeHash: null,
    setupCodeExpiresAt: null,
    totpEnabled: false,
  }
  const techs = new Map([
    [TECH_PPI, { id: TECH_PPI, name: "Ada", phone: "2165550142", language: "en", active: true, plant: "ppi" }],
    [TECH_ACME, { id: TECH_ACME, name: "Bo", phone: "4195550100", language: "es", active: true, plant: "acme" }],
  ])
  const plants = new Map([
    ["ppi", "PPI"],
    ["acme", "Acme"],
  ])
  const schedules: AdminSchedule[] = []
  const log: string[] = []
  const equipment: (EquipmentRecord & { plant: string })[] = [
    { id: EQUIP_ACME, plant: "acme", name: "Press 1", location: "Line 1", asset_code: "A-1" },
  ]
  const sameMachine = (a: EquipmentInput, b: EquipmentInput) =>
    a.name.toLowerCase() === b.name.toLowerCase() &&
    (a.location ?? "").toLowerCase() === (b.location ?? "").toLowerCase() &&
    (a.asset_code ?? "") === (b.asset_code ?? "")

  const deps: AdminDeps = {
    secret: options.secret === undefined ? SECRET : options.secret,
    secureCookies: true,
    now: () => now,
    async getPlantAdmin(id) {
      const row = plantAdmins.get(id)
      return row ? { ...row } : null
    },
    async savePlantAdminFailure(id, failedAttempts, lockedUntil) {
      const row = plantAdmins.get(id)
      if (row) plantAdmins.set(id, { ...row, failedAttempts, lockedUntil })
    },
    async setPlantPassword(id, hash, sessionVersion) {
      plantAdmins.set(id, { hash, sessionVersion, failedAttempts: 0, lockedUntil: null })
    },
    async getOwner() {
      return { ...owner }
    },
    async saveOwnerFailure(failedAttempts, lockedUntil) {
      owner.failedAttempts = failedAttempts
      owner.lockedUntil = lockedUntil
    },
    async setOwnerPassword(hash, sessionVersion, consume) {
      if (consume && owner.setupCodeHash !== consume) return false
      Object.assign(owner, {
        hash,
        sessionVersion,
        failedAttempts: 0,
        lockedUntil: null,
        setupCodeHash: null,
        setupCodeExpiresAt: null,
      })
      return true
    },
    async listPlants() {
      return [...plants].map(([id, name]) => ({ id, name, hasPassword: plantAdmins.has(id) }))
    },
    async plantExists(id) {
      return plants.has(id)
    },
    async createPlant(plant) {
      if (plants.has(plant.id)) return "A plant with that ID already exists."
      plants.set(plant.id, plant.name)
      return null
    },
    async listTechnicians(id) {
      return [...techs.values()].filter((t) => t.plant === id).map((t) => ({ id: t.id, name: t.name, phone: t.phone, language: t.language, active: t.active }))
    },
    async listSchedules(id) {
      return schedules.filter((s) => s.plant_id === id)
    },
    async listOverrides() {
      return []
    },
    async getTechnicianPlant(id) {
      return techs.get(id)?.plant ?? null
    },
    async setTechnicianActive(id, active) {
      log.push(`active ${id} ${active}`)
    },
    async replaceSchedules(id, rows) {
      log.push(`schedules ${id} ${rows.length}`)
      schedules.splice(0, schedules.length, ...schedules.filter((s) => s.plant_id !== id), ...rows)
    },
    async saveOverride(row) {
      log.push(`override ${row.technician_id} ${row.override_date} ${row.start_time}`)
    },
    async deleteTechnician(id) {
      log.push(`delete ${id}`)
    },
    async listEquipment(plantId) {
      return equipment.filter((e) => e.plant === plantId).map(({ id, name, location, asset_code }) => ({ id, name, location, asset_code }))
    },
    async addEquipment(plantId, item) {
      if (equipment.some((e) => e.plant === plantId && sameMachine(e, item))) return "duplicate"
      const id = `00000000-0000-4000-8000-${String(equipment.length + 1).padStart(12, "0")}`
      equipment.push({ id, plant: plantId, ...item })
      log.push(`equipment ${plantId} ${item.name} ${item.location} ${item.asset_code}`)
      return null
    },
    async updateEquipment(plantId, id, item) {
      const row = equipment.find((e) => e.id === id && e.plant === plantId)
      if (!row) return "missing"
      if (equipment.some((e) => e.id !== id && e.plant === plantId && sameMachine(e, item))) return "duplicate"
      Object.assign(row, item)
      log.push(`equipment saved ${id} ${item.asset_code}`)
      return null
    },
    async deleteEquipment(plantId, id) {
      const index = equipment.findIndex((e) => e.id === id && e.plant === plantId)
      if (index < 0) return false
      equipment.splice(index, 1)
      log.push(`equipment deleted ${id}`)
      return true
    },
    async joinTechnician(id, name) {
      log.push(`join ${id} ${name}`)
      return { ok: true, action: "insert", multiPlant: false }
    },
  }
  return {
    deps,
    equipment,
    owner,
    plantAdmins,
    log,
    advance: (ms: number) => {
      now += ms
    },
    giveSetupCode(code: string, minutes = 30) {
      owner.setupCodeHash = hashSetupCode(code)
      owner.setupCodeExpiresAt = new Date(now + minutes * 60_000).toISOString()
    },
  }
}

function post(path: string, body: unknown, cookie?: string, headers: Record<string, string> = {}) {
  return new Request(`https://www.qrcall.app${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", host: "www.qrcall.app", ...(cookie ? { cookie } : {}), ...headers },
    body: JSON.stringify(body),
  })
}

function cookieFrom(response: Response): string {
  const header = response.headers.get("set-cookie") || ""
  return header.split(";")[0]
}

async function signInPlant(f: ReturnType<typeof fakeDeps>, plantId: string, password: string) {
  const res = await handleAdminLogin(post("/api/admin/login", { mode: "plant", plantId, password }), f.deps)
  return { res, cookie: cookieFrom(res) }
}

async function setUpOwner(f: ReturnType<typeof fakeDeps>, password = "owner-password-1") {
  const code = "0123456789abcdef0123456789abcdef"
  f.giveSetupCode(code)
  const res = await handleOwnerSetup(post("/api/admin/owner-setup", { code, password }), f.deps)
  assert.equal(res.status, 200)
  return cookieFrom(res)
}

// ---------- passwords and tokens ----------

test("passwords are stored as salted scrypt hashes and checked correctly", async () => {
  const stored = await hashPassword("correct horse battery")
  assert.match(stored, /^scrypt\$15\$8\$1\$[\w-]+\$[\w-]+$/)
  assert.ok(!stored.includes("correct horse"))
  assert.notEqual(stored, await hashPassword("correct horse battery"), "each hash has its own salt")
  assert.equal(await verifyPassword("correct horse battery", stored), true)
  assert.equal(await verifyPassword("correct horse batterY", stored), false)
  assert.equal(await verifyPassword("anything", null), false)
  assert.equal(await verifyPassword("anything", "admin"), false)
  assert.equal(await verifyPassword("anything", "scrypt$30$8$1$abc$def"), false, "refuses absurd cost settings")
})

test("password rules: 10 to 128 characters", () => {
  assert.ok(passwordProblem("short"))
  assert.ok(passwordProblem("          "))
  assert.equal(passwordProblem("ten chars!"), null)
  assert.ok(passwordProblem("x".repeat(129)))
})

test("admin tokens are signed, expire, and cannot be swapped with technician tokens", () => {
  const now = Date.now()
  const token = signAdminSession({ kind: "plant", plantId: "ppi", sessionVersion: 3 }, SECRET, now + ADMIN_SESSION_MS)
  const session = verifyAdminSession(token, SECRET, now)
  assert.deepEqual(
    { k: session?.k, pid: session?.pid, sv: session?.sv, amr: session?.amr },
    { k: "plant", pid: "ppi", sv: 3, amr: ["pwd"] }
  )
  assert.equal(verifyAdminSession(token, "other-secret", now), null)
  assert.equal(verifyAdminSession(token, SECRET, now + ADMIN_SESSION_MS + 1), null, "expires after 12 hours")
  const [body, sig] = token.split(".")
  const forged = Buffer.from(JSON.stringify({ v: 1, k: "owner", pid: null, sv: 3, exp: now + 1000, amr: ["pwd"] })).toString("base64url")
  assert.equal(verifyAdminSession(`${forged}.${sig}`, SECRET, now), null)
  assert.equal(verifyAdminSession(`${body}.${sig}x`, SECRET, now), null)

  // A technician's phone cookie is not an admin sign-in, and the other way round.
  const techToken = signSession(TECH_PPI, "ppi", SECRET, now + 60_000)
  assert.equal(verifyAdminSession(techToken, SECRET, now), null)
  assert.equal(verifySession(token, SECRET, now), null)

  // A token claiming to last much longer than 12 hours is refused even if signed.
  const long = signAdminSession({ kind: "owner", plantId: null, sessionVersion: 1 }, SECRET, now + 30 * ADMIN_SESSION_MS)
  assert.equal(verifyAdminSession(long, SECRET, now), null)
})

test("setup codes match the SQL hash and ignore dashes, spaces and case", () => {
  const raw = "0123456789abcdef0123456789abcdef"
  const sqlHash = crypto.createHash("sha256").update(raw, "utf8").digest("hex")
  assert.equal(hashSetupCode(raw), sqlHash)
  assert.equal(setupCodeMatches("0123-4567-89AB-CDEF-0123-4567-89ab-cdef", sqlHash), true)
  assert.equal(setupCodeMatches(" 0123 4567 89ab cdef 0123 4567 89ab cdef ", sqlHash), true)
  assert.equal(setupCodeMatches("0123-4567", sqlHash), false)
  assert.equal(setupCodeMatches(raw, null), false)
})

test("requests posted from another website are refused", () => {
  const ok = post("/api/admin/login", {}, undefined, { origin: "https://www.qrcall.app" })
  const bad = post("/api/admin/login", {}, undefined, { origin: "https://evil.example" })
  assert.equal(sameOrigin(ok), true)
  assert.equal(sameOrigin(bad), false)
  assert.equal(sameOrigin(post("/api/admin/login", {})), true, "no Origin header (same-site GET/fetch) is fine")
})

// ---------- plant admin sign-in ----------

test("a plant admin signs in with the plant password and gets a 12-hour, httpOnly, strict cookie", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  const { res } = await signInPlant(f, "ppi", "ppi-password-1")
  assert.equal(res.status, 200)
  const header = res.headers.get("set-cookie") || ""
  assert.match(header, new RegExp(`^${ADMIN_COOKIE}=`))
  assert.match(header, /HttpOnly/)
  assert.match(header, /SameSite=Strict/)
  assert.match(header, /Secure/)
  assert.match(header, /Max-Age=43200/)
})

test("wrong plant passwords lock sign-in for 15 minutes after 5 tries", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  for (let i = 1; i <= 4; i++) {
    assert.equal((await signInPlant(f, "ppi", "wrong-password")).res.status, 401)
  }
  assert.equal((await signInPlant(f, "ppi", "wrong-password")).res.status, 429)
  assert.equal((await signInPlant(f, "ppi", "ppi-password-1")).res.status, 429, "even the right password waits")
  f.advance(15 * 60_000 + 1)
  assert.equal((await signInPlant(f, "ppi", "ppi-password-1")).res.status, 200)
  assert.equal(f.plantAdmins.get("ppi")?.failedAttempts, 0)
})

test("a plant with no password cannot be signed in to (no 'admin' default)", async () => {
  const f = fakeDeps()
  assert.equal((await signInPlant(f, "acme", "admin")).res.status, 401)
  assert.equal((await signInPlant(f, "acme", "")).res.status, 401)
})

test("a plant admin can manage only their own plant", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  const { cookie } = await signInPlant(f, "ppi", "ppi-password-1")

  let res = await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", action: "load" }, cookie), f.deps)
  assert.equal(res.status, 200)
  const body = (await res.json()) as { technicians: { id: string }[] }
  assert.deepEqual(body.technicians.map((t) => t.id), [TECH_PPI])

  res = await handleAdminPlant(post("/api/admin/plant", { plantId: "acme", action: "load" }, cookie), f.deps)
  assert.equal(res.status, 403)
  res = await handleAdminPlants(post("/api/admin/plants", { action: "list" }, cookie), f.deps)
  assert.equal(res.status, 403, "plant admins cannot see other plants")
  res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "acme", password: "taken-over-1" }, cookie), f.deps)
  assert.equal(res.status, 403)
  assert.equal((await checkAdmin(post("/x", {}, cookie), f.deps, { owner: true })).ok, false)

  // A technician id from another plant is refused even inside your own plant.
  res = await handleAdminPlant(
    post("/api/admin/plant", { plantId: "ppi", action: "setActive", technicianId: TECH_ACME, active: false }, cookie),
    f.deps
  )
  assert.equal(res.status, 404)
  res = await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", action: "deleteTechnician", technicianId: TECH_ACME }, cookie), f.deps)
  assert.equal(res.status, 404)
  res = await handleAdminPlant(
    post("/api/admin/plant", { plantId: "ppi", action: "saveWeekly", rules: [{ technicianId: TECH_ACME, days: [1], start: "06:00", end: "14:30" }] }, cookie),
    f.deps
  )
  assert.equal(res.status, 404)
  assert.deepEqual(f.log, [])
})

test("plant admin changes are validated and saved for that plant", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  const { cookie } = await signInPlant(f, "ppi", "ppi-password-1")
  const call = (body: Record<string, unknown>) => handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", ...body }, cookie), f.deps)

  assert.equal((await call({ action: "saveWeekly", rules: [{ technicianId: TECH_PPI, days: [1, 2, 2], start: "06:00", end: "14:30" }] })).status, 200)
  assert.equal((await call({ action: "saveWeekly", rules: [{ technicianId: TECH_PPI, days: [7], start: "06:00", end: "14:30" }] })).status, 400)
  assert.equal((await call({ action: "saveWeekly", rules: [{ technicianId: TECH_PPI, days: [1], start: "6am", end: "14:30" }] })).status, 400)
  assert.equal((await call({ action: "saveOverride", technicianId: TECH_PPI, date: "2026-12-24", start: "08:00", end: "12:00" })).status, 200)
  assert.equal((await call({ action: "saveOverride", technicianId: TECH_PPI, date: "2026-12-25", start: "", end: "" })).status, 200)
  assert.equal((await call({ action: "saveOverride", technicianId: TECH_PPI, date: "Dec 25", start: "", end: "" })).status, 400)
  assert.equal((await call({ action: "setActive", technicianId: TECH_PPI, active: false })).status, 200)
  assert.equal((await call({ action: "addTechnician", name: "Cy", phone: "555" })).status, 400)
  assert.equal((await call({ action: "addTechnician", name: "Cy", phone: "(419) 555-0177" })).status, 200)
  assert.equal((await call({ action: "addEquipment", name: "Filler 3", location: "Line 2" })).status, 200)
  assert.equal((await call({ action: "nope" })).status, 400)
  assert.deepEqual(f.log, [
    "schedules ppi 2",
    `override ${TECH_PPI} 2026-12-24 08:00`,
    `override ${TECH_PPI} 2026-12-25 null`,
    `active ${TECH_PPI} false`,
    "join ppi Cy",
    "equipment ppi Filler 3 Line 2 null",
  ])
})

test("a 12-hour sign-in ends, and resetting a plant password signs out the old sessions", async () => {
  const f = fakeDeps()
  const ownerCookie = await setUpOwner(f)
  let res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "ppi", password: "ppi-password-1" }, ownerCookie), f.deps)
  assert.equal(res.status, 200)
  const { cookie } = await signInPlant(f, "ppi", "ppi-password-1")
  assert.equal((await checkAdmin(post("/x", {}, cookie), f.deps, { plantId: "ppi" })).ok, true)

  res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "ppi", password: "ppi-password-2" }, ownerCookie), f.deps)
  assert.equal(res.status, 200)
  const after = await checkAdmin(post("/x", {}, cookie), f.deps, { plantId: "ppi" })
  assert.equal(after.ok ? 200 : after.status, 401)

  const fresh = (await signInPlant(f, "ppi", "ppi-password-2")).cookie
  f.advance(ADMIN_SESSION_MS + 1)
  const expired = await checkAdmin(post("/x", {}, fresh), f.deps, { plantId: "ppi" })
  assert.equal(expired.ok ? 200 : expired.status, 401)
})

test("a plant admin can change their own password only with the current one", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  const { cookie } = await signInPlant(f, "ppi", "ppi-password-1")
  let res = await handleAdminPassword(
    post("/api/admin/password", { target: "plant", plantId: "ppi", currentPassword: "guess-guess", password: "ppi-password-2" }, cookie),
    f.deps
  )
  assert.equal(res.status, 401)
  res = await handleAdminPassword(
    post("/api/admin/password", { target: "plant", plantId: "ppi", currentPassword: "ppi-password-1", password: "ppi-password-2" }, cookie),
    f.deps
  )
  assert.equal(res.status, 200)
  const newCookie = cookieFrom(res)
  assert.ok(newCookie, "the person who changed it stays signed in")
  assert.equal((await checkAdmin(post("/x", {}, newCookie), f.deps, { plantId: "ppi" })).ok, true)
  assert.equal((await signInPlant(f, "ppi", "ppi-password-2")).res.status, 200)
})

// ---------- owner ----------

test("before setup, the owner is sent to first-time setup", async () => {
  const f = fakeDeps()
  const res = await handleAdminLogin(post("/api/admin/login", { mode: "owner", password: "anything-at-all" }), f.deps)
  assert.equal(res.status, 409)
  assert.equal(((await res.json()) as { needsSetup: boolean }).needsSetup, true)
  const session = (await (await handleAdminSession(new Request("https://www.qrcall.app/api/admin/session"), f.deps)).json()) as {
    ownerSetUp: boolean
  }
  assert.equal(session.ownerSetUp, false)
})

test("owner setup needs a fresh setup code from Supabase, and each code works once", async () => {
  const f = fakeDeps()
  const code = "fedcba9876543210fedcba9876543210"
  const setup = (body: Record<string, unknown>) => handleOwnerSetup(post("/api/admin/owner-setup", body), f.deps)

  assert.equal((await setup({ code, password: "owner-password-1" })).status, 401, "no code made yet")
  f.giveSetupCode(code)
  assert.equal((await setup({ code: "0000", password: "owner-password-1" })).status, 401)
  assert.equal((await setup({ code, password: "short" })).status, 400)
  const ok = await setup({ code: code.toUpperCase().replace(/(.{4})/g, "$1-"), password: "owner-password-1" })
  assert.equal(ok.status, 200)
  assert.ok(cookieFrom(ok))
  assert.equal((await setup({ code, password: "owner-password-2" })).status, 401, "used up")

  f.giveSetupCode(code, 30)
  f.advance(31 * 60_000)
  assert.equal((await setup({ code, password: "owner-password-2" })).status, 401, "expired")
})

test("the owner can manage every plant, set plant passwords and add plants", async () => {
  const f = fakeDeps()
  const cookie = await setUpOwner(f)
  assert.equal((await handleAdminPlant(post("/api/admin/plant", { plantId: "acme", action: "load" }, cookie), f.deps)).status, 200)
  assert.equal((await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", action: "load" }, cookie), f.deps)).status, 200)

  let res = await handleAdminPlants(post("/api/admin/plants", { action: "list" }, cookie), f.deps)
  assert.equal(res.status, 200)
  res = await handleAdminPlants(post("/api/admin/plants", { action: "create", id: "admin", name: "Bad" }, cookie), f.deps)
  assert.equal(res.status, 400, "plant ids cannot reuse a page name")
  res = await handleAdminPlants(post("/api/admin/plants", { action: "create", id: "ppi", name: "Again" }, cookie), f.deps)
  assert.equal(res.status, 400)
  res = await handleAdminPlants(post("/api/admin/plants", { action: "create", id: "toledo-1", name: "Toledo" }, cookie), f.deps)
  assert.equal(res.status, 200)
  const plants = ((await res.json()) as { plants: { id: string }[] }).plants.map((p) => p.id)
  assert.ok(plants.includes("toledo-1"))

  res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "toledo-1", password: "short" }, cookie), f.deps)
  assert.equal(res.status, 400)
  res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "nope", password: "long-enough-1" }, cookie), f.deps)
  assert.equal(res.status, 404)
  res = await handleAdminPassword(post("/api/admin/password", { target: "plant", plantId: "toledo-1", password: "long-enough-1" }, cookie), f.deps)
  assert.equal(res.status, 200)
  assert.equal((await signInPlant(f, "toledo-1", "long-enough-1")).res.status, 200)
})

test("owner password: lockout after 5 wrong tries, and changing it signs out other browsers", async () => {
  const f = fakeDeps()
  const first = await setUpOwner(f, "owner-password-1")
  const login = (password: string) => handleAdminLogin(post("/api/admin/login", { mode: "owner", password }), f.deps)
  const second = cookieFrom(await login("owner-password-1"))
  assert.ok(second)

  const res = await handleAdminPassword(post("/api/admin/password", { target: "owner", currentPassword: "owner-password-1", password: "owner-password-2" }, first), f.deps)
  assert.equal(res.status, 200)
  const kept = cookieFrom(res)
  assert.equal((await checkAdmin(post("/x", {}, kept), f.deps, { owner: true })).ok, true)
  const old = await checkAdmin(post("/x", {}, second), f.deps, { owner: true })
  assert.equal(old.ok ? 200 : old.status, 401)

  for (let i = 1; i <= 4; i++) assert.equal((await login("wrong-wrong")).status, 401)
  assert.equal((await login("wrong-wrong")).status, 429)
  assert.equal((await login("owner-password-2")).status, 429)
  f.advance(15 * 60_000 + 1)
  assert.equal((await login("owner-password-2")).status, 200)
})

test("a setup code also unlocks a locked-out owner (forgot password)", async () => {
  const f = fakeDeps()
  await setUpOwner(f, "owner-password-1")
  f.owner.lockedUntil = new Date(Date.parse("2027-01-01T00:00:00Z")).toISOString()
  const cookie = await setUpOwner(f, "owner-password-9")
  assert.equal((await checkAdmin(post("/x", {}, cookie), f.deps, { owner: true })).ok, true)
  assert.equal(f.owner.lockedUntil, null)
})

test("without TECH_SESSION_SECRET on the server, admin sign-in is refused (setup message)", async () => {
  const f = fakeDeps({ secret: null })
  assert.equal((await handleAdminLogin(post("/api/admin/login", { mode: "owner", password: "x" }), f.deps)).status, 503)
  const check = await checkAdmin(post("/x", {}), f.deps, { plantId: "ppi" })
  assert.equal(check.ok ? 200 : check.status, 503)
})

test("cross-site requests with a valid cookie are still refused", async () => {
  const f = fakeDeps()
  const cookie = await setUpOwner(f)
  const res = await handleAdminPlant(
    post("/api/admin/plant", { plantId: "ppi", action: "load" }, cookie, { origin: "https://evil.example" }),
    f.deps
  )
  assert.equal(res.status, 403)
})

// ---------- source checks ----------

test("no hard-coded admin passwords or typed TECH_SESSION_SECRET boxes are left", () => {
  const files = [
    "app/admin/page.tsx",
    "app/[plant]/admin/admin-client.tsx",
    "components/multi-plant-phones.tsx",
    "components/plant-logo-upload.tsx",
  ]
  for (const file of files) {
    const source = read(file)
    for (const old of ["ppi2026", "tomatoes11", "MyPlant2026", "PLANT_PASSWORDS", "ADMIN_PASSWORD", ': "admin"', "adminSecret"]) {
      assert.ok(!source.includes(old), `${file} still contains ${old}`)
    }
    assert.ok(!source.includes("TECH_SESSION_SECRET"), `${file} still asks a person for TECH_SESSION_SECRET`)
    assert.ok(!/from\(["'](technicians|schedules|schedule_overrides|equipment)["']\)\s*\.(insert|update|delete|upsert)/.test(source), `${file} writes with the browser key`)
  }
})

test("admin migration: hashes only, RLS on, no browser access, setup code only from the dashboard", () => {
  const dir = new URL("../supabase/migrations/", import.meta.url)
  const file = readdirSync(dir).find((name) => name.endsWith("_per_plant_admin_sign_in.sql"))
  assert.ok(file, "migration file exists")
  const sql = read(`supabase/migrations/${file}`).toLowerCase()
  for (const table of ["plant_admins", "owner_account"]) {
    assert.match(sql, new RegExp(`create table if not exists public\\.${table}`))
    assert.match(sql, new RegExp(`alter table public\\.${table} enable row level security`))
    assert.match(sql, new RegExp(`revoke all on table public\\.${table} from public, anon, authenticated`))
  }
  assert.match(sql, /revoke all on function public\.qrcall_owner_setup_code\(\) from public, anon, authenticated, service_role/)
  assert.ok(!/security definer/.test(sql), "nothing here runs with raised privileges")
  assert.ok(!/create policy/.test(sql), "no policies: only the server (service role) can read these tables")
  assert.ok(!/drop table|truncate|delete from/.test(sql), "safe to run more than once")
})

test("after-deploy lockdown removes browser writes to admin tables but leaves technicians and reads alone", () => {
  const sql = read("supabase/after-deploy/lock-admin-tables.sql")
  const statements = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .toLowerCase()
  for (const table of ["schedules", "schedule_overrides", "equipment", "plants"]) {
    assert.match(statements, new RegExp(`revoke insert, update, delete on table public\\.${table} from anon, authenticated`))
  }
  assert.ok(!statements.includes("technicians"), "tech sign-up still writes technicians from the browser")
  assert.ok(!/revoke select|revoke all|drop table|select policy/.test(statements), "reading stays public for the board and call form")
  assert.ok(!/select/.test(statements.replace(/drop policy if exists "[^"]+"/g, "")), "no read policy is dropped")
})

test("plant admins list, add, edit and delete their own equipment, with optional asset codes", async () => {
  const f = fakeDeps()
  await f.deps.setPlantPassword("ppi", await hashPassword("ppi-password-1"), 1)
  const { cookie } = await signInPlant(f, "ppi", "ppi-password-1")
  const call = async (body: Record<string, unknown>) => {
    const res = await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", ...body }, cookie), f.deps)
    return { status: res.status, data: (await res.json()) as Record<string, unknown> }
  }

  assert.equal((await call({ action: "addEquipment", name: "  Door  Foamer # 3 ", location: " Finished Goods Man Door NE ", assetCode: "" })).status, 200)
  assert.equal((await call({ action: "addEquipment", name: "CVP Bag sealer", location: "FC Processing", assetCode: "323.0" })).status, 200)
  // The same machine twice is refused; the same name somewhere else is fine.
  assert.equal((await call({ action: "addEquipment", name: "door foamer # 3", location: "finished goods man door ne" })).status, 409)
  assert.equal((await call({ action: "addEquipment", name: "Door Foamer # 3", location: "Pit Room" })).status, 200)
  assert.equal((await call({ action: "addEquipment", name: "   ", location: "Pit Room" })).status, 400)
  assert.equal((await call({ action: "addEquipment", name: "Filler", assetCode: "x".repeat(61) })).status, 400)

  const list = await call({ action: "listEquipment" })
  assert.equal(list.status, 200)
  const rows = list.data.equipment as EquipmentRecord[]
  assert.equal(rows.length, 3, "only this plant's machines")
  const sealer = rows.find((r) => r.name === "CVP Bag sealer")!
  assert.equal(sealer.asset_code, "323", "spreadsheet-style 323.0 is saved as 323")
  assert.deepEqual(rows.find((r) => r.location === "Finished Goods Man Door NE"), {
    id: rows[0].id,
    name: "Door Foamer # 3",
    location: "Finished Goods Man Door NE",
    asset_code: null,
  })

  assert.equal((await call({ action: "updateEquipment", equipmentId: sealer.id, name: "CVP Bag sealer", location: "FC Processing", assetCode: "PPI-0323" })).status, 200)
  assert.equal(f.equipment.find((e) => e.id === sealer.id)!.asset_code, "PPI-0323")
  assert.equal((await call({ action: "updateEquipment", equipmentId: "not-a-uuid", name: "X" })).status, 404)

  // Another plant's machine cannot be read, changed or deleted from here.
  assert.equal((await call({ action: "updateEquipment", equipmentId: EQUIP_ACME, name: "Hacked" })).status, 404)
  assert.equal((await call({ action: "deleteEquipment", equipmentId: EQUIP_ACME })).status, 404)
  assert.equal(f.equipment.find((e) => e.id === EQUIP_ACME)!.name, "Press 1")

  assert.equal((await call({ action: "deleteEquipment", equipmentId: sealer.id })).status, 200)
  assert.equal((await call({ action: "deleteEquipment", equipmentId: sealer.id })).status, 404)
  assert.equal(((await call({ action: "listEquipment" })).data.equipment as unknown[]).length, 2)
})

test("equipment changes need a plant admin sign-in", async () => {
  const f = fakeDeps()
  for (const action of ["listEquipment", "addEquipment", "updateEquipment", "deleteEquipment"]) {
    const res = await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", action, name: "X", equipmentId: EQUIP_ACME }), f.deps)
    assert.equal(res.status, 401, action)
  }
  await f.deps.setPlantPassword("acme", await hashPassword("acme-password-1"), 1)
  const { cookie } = await signInPlant(f, "acme", "acme-password-1")
  const res = await handleAdminPlant(post("/api/admin/plant", { plantId: "ppi", action: "listEquipment" }, cookie), f.deps)
  assert.equal(res.status, 403, "acme's admin cannot see ppi's equipment")
  assert.equal(f.equipment.length, 1)
})

test("asset code migration: adds columns and duplicate guard, keeps browser access read-only", () => {
  const sql = read("supabase/migrations/20261201120000_equipment_asset_codes.sql")
  const statements = sql
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .toLowerCase()
  assert.match(statements, /alter table public\.equipment add column if not exists asset_code text;/)
  assert.match(statements, /alter table public\.service_calls add column if not exists asset_code text;/)
  assert.match(statements, /create unique index if not exists equipment_plant_name_location_asset_key/)
  assert.match(statements, /on delete set null/)
  assert.match(statements, /not exists \(select 1 from public\.service_calls s where s\.equipment_id = e\.id\)/, "never deletes a machine a call points to")
  assert.ok(!/\bgrant\b|create policy|drop policy|disable row level security|truncate|drop table/.test(statements), "no change to who can write")
})
