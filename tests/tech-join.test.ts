import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { joinPlant, type JoinDb } from "../lib/tech-join"
import { OTHER_PLANT_MESSAGE } from "../lib/tech-signup"
import { formatPhoneKey, handleMultiPlantPhones, type MultiPlantDeps } from "../lib/multi-plant"

type Row = { id: string; plant_id: string | null; phone: string }

function fakeDb(rows: Row[], approved: string[] = [], failInsertWith?: string) {
  const calls: string[] = []
  const db: JoinDb = {
    async findByPhone(phone) {
      calls.push("find")
      return { data: rows.filter((r) => r.phone === phone).map(({ id, plant_id }) => ({ id, plant_id })), error: null }
    },
    async isMultiPlantPhone(phone) {
      calls.push("approved?")
      return approved.includes(phone)
    },
    async update(id, values) {
      calls.push(`update ${id} ${JSON.stringify(values)}`)
      return { error: null }
    },
    async insert(values) {
      calls.push(`insert ${JSON.stringify(values)}`)
      return failInsertWith ? { error: { code: "23505", message: failInsertWith } } : { error: null }
    },
  }
  return { db, calls }
}

const PPI_TECH: Row = { id: "t1", plant_id: "ppi", phone: "4195550100" }

test("PPI tech signing up at another plant (not approved) is refused and nothing is written", async () => {
  const { db, calls } = fakeDb([PPI_TECH])
  const result = await joinPlant(db, { name: "Ada", phone: "4195550100", plantId: "QRcall", language: "en", smsConsent: true })
  assert.deepEqual(result, { ok: false, reason: "other-plant", message: OTHER_PLANT_MESSAGE })
  assert.deepEqual(calls, ["find", "approved?"])
})

test("PPI tech re-signing up at PPI is updated the same way as before (no allowlist lookup)", async () => {
  const { db, calls } = fakeDb([PPI_TECH])
  const result = await joinPlant(db, { name: "Ada", phone: "4195550100", plantId: "ppi", language: "es", smsConsent: true })
  assert.deepEqual(result, { ok: true, action: "update", multiPlant: false })
  assert.deepEqual(calls, ["find", 'update t1 {"name":"Ada","active":true,"language":"es","sms_consent":true}'])
})

test("brand-new number at PPI is inserted with the same fields as before", async () => {
  const { db, calls } = fakeDb([])
  const result = await joinPlant(db, { name: "Bo", phone: "4195550111", plantId: "ppi", language: "en", smsConsent: true })
  assert.deepEqual(result, { ok: true, action: "insert", multiPlant: false })
  assert.deepEqual(calls, [
    "find",
    'insert {"name":"Bo","active":true,"language":"en","sms_consent":true,"phone":"4195550111","plant_id":"ppi"}',
  ])
})

test("approved number gets a separate row at the second plant; the PPI row is untouched", async () => {
  const { db, calls } = fakeDb([PPI_TECH], ["4195550100"])
  const result = await joinPlant(db, { name: "Robert", phone: "4195550100", plantId: "QRcall", language: "en", smsConsent: true })
  assert.deepEqual(result, { ok: true, action: "insert", multiPlant: true })
  assert.equal(calls.filter((c) => c.startsWith("update")).length, 0)
  assert.match(calls.at(-1) ?? "", /"plant_id":"QRcall"/)
})

test("database trigger refusal shows the one-plant message", async () => {
  const { db } = fakeDb([], [], "phone_at_other_plant")
  const result = await joinPlant(db, { name: "Cy", phone: "(419) 555-0100", plantId: "QRcall" })
  assert.deepEqual(result, { ok: false, reason: "other-plant", message: OTHER_PLANT_MESSAGE })
})

test("admin add-only never edits a technician already at the plant", async () => {
  const { db, calls } = fakeDb([PPI_TECH])
  const result = await joinPlant(db, { name: "Ada", phone: "4195550100", plantId: "ppi", addOnly: true })
  assert.equal(result.ok, false)
  assert.equal(calls.some((c) => c.startsWith("update") || c.startsWith("insert")), false)
})

test("admin add uses the same fields as before (no language, no consent)", async () => {
  const { db, calls } = fakeDb([])
  await joinPlant(db, { name: "Di", phone: "+14195550122", plantId: "ppi", addOnly: true })
  assert.equal(calls.at(-1), 'insert {"name":"Di","active":true,"phone":"+14195550122","plant_id":"ppi"}')
})

// ---- owner list API ----

function listDeps(secret: string | null = "s3cret") {
  const store = new Map<string, string | null>()
  const deps: MultiPlantDeps = {
    // Stands in for the owner sign-in: tests pass "adminSecret" in the body, copied to a header by req().
    adminGate: async (request, need) => {
      assert.deepEqual(need, { owner: true })
      if (!secret) return { ok: false, status: 503, error: "not set up" }
      if (request.headers.get("x-test-admin") !== secret) return { ok: false, status: 401, error: "Sign in" }
      return { ok: true, session: { v: 1, k: "owner", pid: null, sv: 1, exp: Date.now() + 1000, amr: ["pwd"] } }
    },
    async list() {
      return [...store].map(([phone_key, label]) => ({ phone_key, label, created_at: null }))
    },
    async add(key, label) {
      store.set(key, label)
    },
    async remove(key) {
      store.delete(key)
    },
  }
  return { deps, store }
}

function req(body: Record<string, unknown>) {
  const { adminSecret, ...rest } = body
  return new Request("http://localhost/api/owner/multi-plant-phones", {
    method: "POST",
    body: JSON.stringify(rest),
    headers: typeof adminSecret === "string" ? { "x-test-admin": adminSecret } : {},
  })
}

test("owner list refuses anyone not signed in as the owner", async () => {
  const { deps } = listDeps()
  assert.equal((await handleMultiPlantPhones(req({ adminSecret: "nope", action: "list" }), deps)).status, 401)
  assert.equal((await handleMultiPlantPhones(req({ action: "list" }), deps)).status, 401)
  assert.equal((await handleMultiPlantPhones(req({ adminSecret: "x" }), listDeps(null).deps)).status, 503)
})

test("owner can add and remove numbers; numbers are stored as 10 digits", async () => {
  const { deps, store } = listDeps()
  let res = await handleMultiPlantPhones(req({ adminSecret: "s3cret", action: "add", phone: "+1 (419) 555-0100", label: " Owner " }), deps)
  assert.equal(res.status, 200)
  assert.deepEqual([...store], [["4195550100", "Owner"]])
  const body = (await res.json()) as { phones: { display: string }[] }
  assert.equal(body.phones[0].display, "(419) 555-0100")

  res = await handleMultiPlantPhones(req({ adminSecret: "s3cret", action: "add", phone: "555" }), deps)
  assert.equal(res.status, 400)

  res = await handleMultiPlantPhones(req({ adminSecret: "s3cret", action: "remove", phone: "419.555.0100" }), deps)
  assert.equal(res.status, 200)
  assert.equal(store.size, 0)
})

test("formatPhoneKey", () => {
  assert.equal(formatPhoneKey("4195550100"), "(419) 555-0100")
  assert.equal(formatPhoneKey("abc"), "abc")
})

test("migration keeps the one-plant rule and contains no real phone numbers", () => {
  const sql = readFileSync(new URL("../supabase/migrations/20261128120000_multi_plant_phone_exceptions.sql", import.meta.url), "utf8")
  assert.match(sql, /drop constraint if exists technicians_phone_key/)
  assert.match(sql, /unique index if not exists technicians_plant_phone_key\s+on public\.technicians \(plant_id, phone\)/)
  assert.match(sql, /raise exception 'phone_at_other_plant'/)
  assert.match(sql, /revoke all on table public\.multi_plant_phones from public, anon, authenticated/)
  // Only the 555-01xx example number may appear.
  const numbers = sql.match(/\d{3}-\d{3}-\d{4}/g) ?? []
  assert.ok(numbers.every((n) => /555-01\d\d$/.test(n)))
})
