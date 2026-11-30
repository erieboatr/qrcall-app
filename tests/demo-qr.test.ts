import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  DEMO_MACHINES,
  DEMO_RATE_GLOBAL_PER_DAY,
  DEMO_RATE_PER_IP_PER_DAY,
  decideDemoRateLimit,
  demoCallPath,
  demoCallUrl,
  formatDemoLeadSuffix,
  formatTechAlertText,
  hashIp,
  isDemoPlant,
  normalizeDemoPhone,
  parseDemoSubmit,
  rateLimitMessage,
  submitDemoCall,
  type DemoSubmitDeps,
  type DemoSubmitInput,
} from "../lib/demo"
import { DEMO_PLANT_ID } from "../lib/plants"
import { handleClearOldDemoCalls, handleDemoSubmit } from "../lib/demo-handlers"

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")

function input(overrides: Partial<DemoSubmitInput> = {}): DemoSubmitInput {
  return {
    plantId: "QRcall",
    equipmentName: "Conveyor 1",
    location: "Line 1",
    priority: "Medium",
    description: "Belt is drifting",
    submitterName: "Jane Perez",
    company: "Acme Packing",
    phone: "419-555-0100",
    consent: true,
    language: "en",
    photoUrl: null,
    ...overrides,
  }
}

function deps(log?: string[]): DemoSubmitDeps & { calls: string[] } {
  const calls: string[] = log ?? []
  return {
    calls,
    now: () => Date.parse("2026-11-29T17:00:00-05:00"),
    randomId: () => "11111111-1111-4111-8111-111111111111",
    countRecentFromIp: async () => 0,
    countFromIpToday: async () => 0,
    countGlobalToday: async () => 0,
    logSubmit: async (ipHash) => {
      calls.push(`log ${ipHash}`)
    },
    insertLead: async (row) => {
      calls.push(`lead ${row.serviceCallId} ${row.name} ${row.company} ${row.phone} ${row.consented}`)
    },
    insertCall: async (row) => {
      calls.push(`call ${row.id} ${row.plantId} ${row.equipmentName} ${row.submitterName}`)
    },
    clearOldDemoCalls: async () => {
      calls.push("clear")
    },
  }
}

test("demo plant id and the three sample machines have stable call links", () => {
  assert.equal(DEMO_PLANT_ID, "QRcall")
  assert.equal(isDemoPlant("QRcall"), true)
  assert.equal(isDemoPlant("ppi"), false)
  assert.equal(isDemoPlant("qrcall"), false)
  assert.deepEqual(
    DEMO_MACHINES.map((m) => m.name),
    ["Conveyor 1", "Filler", "Case Packer"]
  )
  assert.equal(demoCallPath(DEMO_MACHINES[0]), "/call?plant=QRcall&equip=Conveyor+1&loc=Line+1")
  assert.equal(
    demoCallUrl(DEMO_MACHINES[1]),
    "https://www.qrcall.app/call?plant=QRcall&equip=Filler&loc=Filling+Room"
  )
  assert.doesNotMatch(demoCallPath(DEMO_MACHINES[0]), /Demo Boiler/)
})

test("tech alert wording is unchanged for a real plant", () => {
  const text = formatTechAlertText({
    plantId: "ppi",
    equipmentName: "Case packer 3",
    location: "Line B",
    priority: "Critical",
    lead: { name: "Jane", company: "Acme", phone: "4195550100", consented: true },
  })
  assert.equal(text, "Service Call: Case packer 3 at Line B. Priority: Critical.")
  assert.doesNotMatch(text, /Demo lead/)
  assert.doesNotMatch(text, /QRcall/)
})

test("QRcall alerts append a demo lead only with phone and consent", () => {
  const base = "Service Call: Filler at Filling Room. Priority: High."
  assert.equal(
    formatTechAlertText({ plantId: "QRcall", equipmentName: "Filler", location: "Filling Room", priority: "High" }),
    base
  )
  assert.equal(
    formatTechAlertText({
      plantId: "QRcall",
      equipmentName: "Filler",
      location: "Filling Room",
      priority: "High",
      lead: { name: "Jane Perez", company: "Acme Packing", phone: "4195550100", consented: true },
    }),
    `${base} Demo lead: Jane Perez, Acme Packing, 4195550100`
  )
  assert.equal(
    formatDemoLeadSuffix({ name: "Jane Perez", company: "", phone: "4195550100", consented: true }),
    "Demo lead: Jane Perez, 4195550100"
  )
  assert.equal(formatDemoLeadSuffix({ name: "Jane", company: "Acme", phone: "4195550100", consented: false }), null)
  assert.equal(formatDemoLeadSuffix({ name: "Jane", company: "Acme", phone: "", consented: true }), null)
})

test("a demo submit with consent saves the lead first, then the call, and returns the alert text", async () => {
  const d = deps()
  const result = await submitDemoCall(input(), d, "203.0.113.10")
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(
    result.alertText,
    "Service Call: Conveyor 1 at Line 1. Priority: Medium. Demo lead: Jane Perez, Acme Packing, 4195550100"
  )
  assert.deepEqual(d.calls, [
    "clear",
    "lead 11111111-1111-4111-8111-111111111111 Jane Perez Acme Packing 4195550100 true",
    `log ${hashIp("203.0.113.10")}`,
    "call 11111111-1111-4111-8111-111111111111 QRcall Conveyor 1 Jane Perez",
  ])
})

test("a demo submit without a phone still saves a company-only lead and does not append to the SMS", async () => {
  const d = deps()
  const result = await submitDemoCall(input({ phone: "", consent: false }), d, "203.0.113.10")
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.alertText, "Service Call: Conveyor 1 at Line 1. Priority: Medium.")
  assert.match(d.calls[1], /lead .* Jane Perez Acme Packing null false/)
})

test("a phone number without the consent box is rejected and nothing is saved", async () => {
  const d = deps()
  const result = await submitDemoCall(input({ consent: false }), d, "203.0.113.10")
  assert.deepEqual(result, { ok: false, status: 400, error: "Please check the box if you leave a mobile number." })
  assert.deepEqual(d.calls, [])
})

test("the hidden honeypot field pretends to succeed and does not save a call", async () => {
  const d = deps()
  const result = await submitDemoCall(input({ honeypot: "http://spam.example" }), d, "203.0.113.10")
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.doesNotMatch(result.alertText, /Demo lead/)
  assert.deepEqual(d.calls, [])
})

test("a submit for any plant other than QRcall is refused", async () => {
  const d = deps()
  const result = await submitDemoCall(input({ plantId: "ppi" }), d, "203.0.113.10")
  assert.deepEqual(result, { ok: false, status: 400, error: "This form is only for the QRcall demo plant." })
  assert.deepEqual(d.calls, [])
})

test("rate limits are applied before a call is saved", async () => {
  assert.deepEqual(decideDemoRateLimit({ recentFromIp: 1, fromIpToday: 0, globalToday: 0 }), { ok: false, reason: "ip-window" })
  assert.deepEqual(decideDemoRateLimit({ recentFromIp: 0, fromIpToday: DEMO_RATE_PER_IP_PER_DAY, globalToday: 0 }), {
    ok: false,
    reason: "ip-day",
  })
  assert.deepEqual(decideDemoRateLimit({ recentFromIp: 0, fromIpToday: 0, globalToday: DEMO_RATE_GLOBAL_PER_DAY }), {
    ok: false,
    reason: "global-day",
  })
  assert.deepEqual(decideDemoRateLimit({ recentFromIp: 0, fromIpToday: 0, globalToday: 0 }), { ok: true })
  assert.match(rateLimitMessage("ip-window"), /couple of minutes/)
  const d = deps()
  d.countRecentFromIp = async () => 1
  const result = await submitDemoCall(input(), d, "203.0.113.10")
  assert.equal(result.ok, false)
  if (result.ok) return
  assert.equal(result.status, 429)
  assert.deepEqual(d.calls, [])
})

test("phone numbers are stored as 10 digits", () => {
  assert.equal(normalizeDemoPhone("(419) 555-0100"), "4195550100")
  assert.equal(normalizeDemoPhone("14195550100"), "4195550100")
  assert.equal(normalizeDemoPhone("short"), null)
  assert.equal(parseDemoSubmit({ plant: "QRcall", submitter: "Ada", consent: true }).submitterName, "Ada")
})

test("the demo submit API checks same-origin and uses the handler", async () => {
  const d = deps()
  const blocked = await handleDemoSubmit(
    new Request("https://www.qrcall.app/api/demo/submit", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://evil.example", host: "www.qrcall.app" },
      body: JSON.stringify(input()),
    }),
    d
  )
  assert.equal(blocked.status, 403)
  const ok = await handleDemoSubmit(
    new Request("https://www.qrcall.app/api/demo/submit", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://www.qrcall.app", host: "www.qrcall.app" },
      body: JSON.stringify({
        plantId: "QRcall",
        equipmentName: "Filler",
        location: "Filling Room",
        priority: "Low",
        submitterName: "Ada",
        company: "",
        phone: "",
        consent: false,
        language: "es",
      }),
    }),
    d
  )
  assert.equal(ok.status, 200)
  const body = (await ok.json()) as { alertText: string }
  assert.equal(body.alertText, "Service Call: Filler at Filling Room. Priority: Low.")
})

test("clearing old demo calls is best-effort and never throws to the page", async () => {
  const ok = await handleClearOldDemoCalls(async () => undefined)
  assert.equal(ok.status, 200)
  const failed = await handleClearOldDemoCalls(async () => {
    throw new Error("nope")
  })
  assert.equal(failed.status, 200)
})

test("SQL and website code never auto-clear or rewrite alerts for plant ppi", () => {
  const sql = read("supabase/migrations/20261129180000_demo_leads_and_qr.sql")
  assert.match(sql, /create table if not exists public\.demo_leads/)
  assert.match(sql, /revoke all on table public\.demo_leads from public, anon, authenticated/)
  assert.match(sql, /revoke all on table public\.demo_submit_log from public, anon, authenticated/)
  assert.match(sql, /with check \(plant_id is distinct from 'QRcall'\)/)
  assert.match(sql, /where plant_id = 'QRcall'/)
  assert.doesNotMatch(sql, /plant_id = 'ppi'/)
  assert.doesNotMatch(sql, /update public\.service_calls[\s\S]*ppi/)
  const fn = read("lib/demo-deps.ts")
  assert.match(fn, /\.eq\("plant_id", DEMO_PLANT_ID\)/)
  assert.doesNotMatch(fn, /'ppi'|"ppi"/)
})

test("the Telnyx SMS function keeps the same wording for every plant and only appends demo leads for QRcall", () => {
  const source = read("supabase/functions/send-sms-alert/index.ts")
  assert.match(
    source,
    /Service Call: \$\{call\.equipment_name \|\| "Unknown"\} at \$\{call\.location \|\| "Unknown location"\}\. Priority: \$\{call\.priority \|\| "Medium"\}\./
  )
  assert.match(source, /call\.plant_id !== DEMO_PLANT_ID/)
  assert.match(source, /Demo lead:/)
  assert.match(source, /from\("demo_leads"\)/)
  assert.doesNotMatch(source, /ppi/)
  assert.doesNotMatch(source, /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/)
})

test("the leftover Demo Boiler demo button is gone, and real plants still have no demo QR wall", () => {
  const plantPage = read("app/[plant]/page.tsx")
  const demoHome = read("components/demo-home.tsx")
  const callPage = read("app/call/page.tsx")
  assert.doesNotMatch(plantPage, /Demo Boiler/)
  assert.match(plantPage, /DemoHome/)
  assert.match(demoHome, /DEMO_MACHINES/)
  assert.match(callPage, /\/api\/demo\/submit/)
  assert.match(read("app/admin/page.tsx"), /Demo leads/)
  assert.match(read("app/[plant]/print/page.tsx"), /Try QRcall/)
})
