import { createHash } from "node:crypto"
import { DEMO_PLANT_ID } from "./plants"
import { SITE_URL } from "./site"
import { phoneKey } from "./tech-auth"

/** Sample machines on the public demo plant. QR codes and the printable sheet use these exact names and locations. */
export const DEMO_MACHINES = [
  { slug: "conveyor-1", name: "Conveyor 1", location: "Line 1" },
  { slug: "filler", name: "Filler", location: "Filling Room" },
  { slug: "case-packer", name: "Case Packer", location: "Packing" },
] as const

export type DemoMachine = (typeof DEMO_MACHINES)[number]

export const DEMO_QR_SRC: Record<DemoMachine["slug"], string> = {
  "conveyor-1": "/demo/conveyor-1.svg",
  filler: "/demo/filler.svg",
  "case-packer": "/demo/case-packer.svg",
}

export const PRIORITY_VALUES = ["Critical", "High", "Medium", "Low"] as const
export type PriorityValue = (typeof PRIORITY_VALUES)[number]

export const DEMO_RATE_WINDOW_MS = 2 * 60 * 1000
export const DEMO_RATE_PER_IP_PER_DAY = 200
export const DEMO_RATE_GLOBAL_PER_DAY = 500
export const DEMO_CALL_MAX_AGE_MS = 60 * 60 * 1000

export function isDemoPlant(plantId: string | null | undefined): boolean {
  return (plantId || "") === DEMO_PLANT_ID
}

export function demoCallPath(machine: { name: string; location: string }): string {
  const params = new URLSearchParams({
    plant: DEMO_PLANT_ID,
    equip: machine.name,
    loc: machine.location,
  })
  return `/call?${params.toString()}`
}

export function demoCallUrl(machine: { name: string; location: string }): string {
  return `${SITE_URL}${demoCallPath(machine)}`
}

export function findDemoMachine(name: string, location: string): DemoMachine | null {
  const n = name.trim()
  const loc = location.trim()
  return DEMO_MACHINES.find((machine) => machine.name === n && machine.location === loc) ?? null
}

/**
 * The technician SMS body. For every plant the first sentence is unchanged:
 * "Service Call: {equipment} at {location}. Priority: {priority}."
 * Only plant QRcall may append " Demo lead: name, company, phone" when the
 * visitor left a number and agreed to a follow-up.
 */
export function formatTechAlertText(input: {
  plantId: string
  equipmentName?: string | null
  location?: string | null
  priority?: string | null
  lead?: { name?: string | null; company?: string | null; phone?: string | null; consented?: boolean | null } | null
}): string {
  const base = `Service Call: ${input.equipmentName || "Unknown"} at ${input.location || "Unknown location"}. Priority: ${input.priority || "Medium"}.`
  if (!isDemoPlant(input.plantId)) return base
  const suffix = formatDemoLeadSuffix(input.lead)
  return suffix ? `${base} ${suffix}` : base
}

export function formatDemoLeadSuffix(
  lead?: { name?: string | null; company?: string | null; phone?: string | null; consented?: boolean | null } | null
): string | null {
  if (!lead?.consented) return null
  const phone = (lead.phone || "").trim()
  if (!phone) return null
  const parts = [lead.name?.trim(), lead.company?.trim(), phone].filter((part): part is string => Boolean(part))
  if (parts.length === 0) return null
  return `Demo lead: ${parts.join(", ")}`
}

export function normalizeDemoPhone(phone: string): string | null {
  const trimmed = phone.trim()
  if (!trimmed) return null
  return phoneKey(trimmed)
}

export type RateDecision =
  | { ok: true }
  | { ok: false; reason: "ip-window" | "ip-day" | "global-day" }

export function decideDemoRateLimit(input: {
  recentFromIp: number
  fromIpToday: number
  globalToday: number
}): RateDecision {
  if (input.recentFromIp > 0) return { ok: false, reason: "ip-window" }
  if (input.fromIpToday >= DEMO_RATE_PER_IP_PER_DAY) return { ok: false, reason: "ip-day" }
  if (input.globalToday >= DEMO_RATE_GLOBAL_PER_DAY) return { ok: false, reason: "global-day" }
  return { ok: true }
}

export function rateLimitMessage(reason: Exclude<RateDecision, { ok: true }>["reason"]): string {
  if (reason === "ip-window") return "Please wait a couple of minutes before submitting another demo call."
  return "This demo has had a lot of tries today. Please try again tomorrow, or email sales@qrcall.app."
}

export function hashIp(ip: string): string {
  return createHash("sha256").update(ip).digest("hex")
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for")
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim()
    if (first) return first
  }
  const real = request.headers.get("x-real-ip")?.trim()
  if (real) return real
  return "unknown"
}

export type DemoSubmitInput = {
  honeypot?: string
  plantId: string
  equipmentName: string
  location: string
  priority: string
  description: string
  submitterName: string
  company: string
  phone: string
  consent: boolean
  language: string
  photoUrl: string | null
}

export type DemoSubmitOk = { ok: true; alertText: string }
export type DemoSubmitErr = { ok: false; status: number; error: string }
export type DemoSubmitResult = DemoSubmitOk | DemoSubmitErr

export type DemoLeadRow = {
  name: string | null
  company: string | null
  phone: string | null
  consented: boolean
  equipment_name: string | null
  location: string | null
  description: string | null
  created_at: string
}

export type DemoSubmitDeps = {
  now?: () => number
  randomId?: () => string
  allowPhotoUrl?: (url: string) => boolean
  countRecentFromIp: (ipHash: string, sinceIso: string) => Promise<number>
  countFromIpToday: (ipHash: string, sinceIso: string) => Promise<number>
  countGlobalToday: (sinceIso: string) => Promise<number>
  logSubmit: (ipHash: string) => Promise<void>
  insertLead: (row: {
    serviceCallId: string
    name: string | null
    company: string | null
    phone: string | null
    consented: boolean
    equipmentName: string
    location: string
    description: string | null
  }) => Promise<void>
  insertCall: (row: {
    id: string
    plantId: string
    equipmentName: string
    location: string
    priority: string
    description: string
    photoUrl: string | null
    language: string
    submitterName: string
  }) => Promise<void>
  clearOldDemoCalls: () => Promise<void>
}

const MAX_NAME = 80
const MAX_COMPANY = 80
const MAX_DESCRIPTION = 2000
const MAX_EQUIP = 80
const MAX_LOC = 80

function clip(value: string, max: number): string {
  return value.trim().slice(0, max)
}

export function parseDemoSubmit(body: Record<string, unknown>): DemoSubmitInput {
  const str = (key: string) => (typeof body[key] === "string" ? body[key] : "")
  const photo = body.photoUrl
  return {
    honeypot: str("website") || str("honeypot"),
    plantId: str("plantId") || str("plant"),
    equipmentName: str("equipmentName") || str("equip"),
    location: str("location") || str("loc"),
    priority: str("priority") || "Medium",
    description: str("description"),
    submitterName: str("submitterName") || str("submitter"),
    company: str("company"),
    phone: str("phone"),
    consent: body.consent === true || body.consent === "true",
    language: str("language") === "es" ? "es" : "en",
    photoUrl: typeof photo === "string" && photo.trim() ? photo.trim() : null,
  }
}

export async function submitDemoCall(input: DemoSubmitInput, deps: DemoSubmitDeps, ip: string): Promise<DemoSubmitResult> {
  // Bots that fill the hidden field get a fake success and are not saved.
  if (input.honeypot) {
    return { ok: true, alertText: formatTechAlertText({ plantId: DEMO_PLANT_ID, equipmentName: input.equipmentName, location: input.location, priority: input.priority }) }
  }
  if (!isDemoPlant(input.plantId)) {
    return { ok: false, status: 400, error: "This form is only for the QRcall demo plant." }
  }
  const equipmentName = clip(input.equipmentName, MAX_EQUIP)
  const location = clip(input.location, MAX_LOC)
  const submitterName = clip(input.submitterName, MAX_NAME)
  const company = clip(input.company, MAX_COMPANY)
  const description = clip(input.description, MAX_DESCRIPTION)
  if (!submitterName) return { ok: false, status: 400, error: "Please enter your name." }
  if (!equipmentName) return { ok: false, status: 400, error: "Please choose a machine." }
  if (!PRIORITY_VALUES.includes(input.priority as PriorityValue)) {
    return { ok: false, status: 400, error: "Please choose a priority." }
  }
  const typedPhone = input.phone.trim()
  const phone = typedPhone ? normalizeDemoPhone(typedPhone) : null
  if (typedPhone && !phone) {
    return { ok: false, status: 400, error: "Enter a valid 10-digit mobile number, or leave it blank." }
  }
  if (phone && !input.consent) {
    return { ok: false, status: 400, error: "Please check the box if you leave a mobile number." }
  }
  if (input.photoUrl && deps.allowPhotoUrl && !deps.allowPhotoUrl(input.photoUrl)) {
    return { ok: false, status: 400, error: "That photo could not be attached." }
  }

  const now = deps.now ? deps.now() : Date.now()
  const windowStart = new Date(now - DEMO_RATE_WINDOW_MS).toISOString()
  const dayStart = new Date(now - 24 * 60 * 60 * 1000).toISOString()
  const ipHash = hashIp(ip)
  const decision = decideDemoRateLimit({
    recentFromIp: await deps.countRecentFromIp(ipHash, windowStart),
    fromIpToday: await deps.countFromIpToday(ipHash, dayStart),
    globalToday: await deps.countGlobalToday(dayStart),
  })
  if (!decision.ok) return { ok: false, status: 429, error: rateLimitMessage(decision.reason) }

  const id = deps.randomId ? deps.randomId() : crypto.randomUUID()
  const consented = Boolean(phone && input.consent)
  const saveLead = consented || Boolean(company)
  const lead = consented
    ? { name: submitterName, company: company || null, phone, consented: true }
    : null

  try {
    await deps.clearOldDemoCalls()
    if (saveLead) {
      // Insert the lead first and wait, so the SMS function can find it when the call is saved next.
      await deps.insertLead({
        serviceCallId: id,
        name: submitterName,
        company: company || null,
        phone: consented ? phone : null,
        consented,
        equipmentName,
        location,
        description: description || null,
      })
    }
    await deps.logSubmit(ipHash)
    await deps.insertCall({
      id,
      plantId: DEMO_PLANT_ID,
      equipmentName,
      location,
      priority: input.priority,
      description,
      photoUrl: input.photoUrl,
      language: input.language,
      submitterName,
    })
  } catch {
    console.error("demo submit failed")
    return { ok: false, status: 500, error: "Could not submit that demo call." }
  }

  return {
    ok: true,
    alertText: formatTechAlertText({
      plantId: DEMO_PLANT_ID,
      equipmentName,
      location,
      priority: input.priority,
      lead,
    }),
  }
}
