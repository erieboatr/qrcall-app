import type { AdminGate } from "./admin-auth"
import { phoneKey } from "./tech-auth"
import { json } from "./tech-handlers"

export type MultiPlantPhone = { phone_key: string; label: string | null; created_at: string | null }

export type MultiPlantDeps = {
  /** Owner sign-in check (see lib/admin-deps.ts). */
  adminGate: AdminGate
  list: () => Promise<MultiPlantPhone[]>
  add: (phoneKey: string, label: string | null) => Promise<void>
  remove: (phoneKey: string) => Promise<void>
}

export class MultiPlantSetupError extends Error {}

const SETUP_MESSAGE =
  "The multi-plant list is not set up yet. Run the multi-plant SQL in Supabase and make sure SUPABASE_SERVICE_ROLE_KEY is set in Vercel."

/** "4195550100" -> "(419) 555-0100" for display. */
export function formatPhoneKey(key: string): string {
  return /^\d{10}$/.test(key) ? `(${key.slice(0, 3)}) ${key.slice(3, 6)}-${key.slice(6)}` : key
}

/**
 * Owner-only: list, add, or remove numbers allowed at more than one plant.
 * Body: { action: "list" | "add" | "remove", phone?, label? }
 * Only a signed-in owner (qrcall.app/admin) can use it.
 */
export async function handleMultiPlantPhones(request: Request, deps: MultiPlantDeps): Promise<Response> {
  let body: Record<string, unknown>
  try {
    const value = (await request.json()) as unknown
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("bad")
    body = value as Record<string, unknown>
  } catch {
    return json({ error: "Expected a JSON body." }, 400)
  }
  const admin = await deps.adminGate(request, { owner: true })
  if (!admin.ok) return json({ error: admin.error }, admin.status)

  const action = typeof body.action === "string" ? body.action : "list"
  try {
    if (action === "add" || action === "remove") {
      const key = phoneKey(typeof body.phone === "string" ? body.phone : "")
      if (!key) return json({ error: "Enter a 10-digit mobile number." }, 400)
      if (action === "add") {
        const rawLabel = typeof body.label === "string" ? body.label.trim().slice(0, 80) : ""
        await deps.add(key, rawLabel || null)
      } else {
        await deps.remove(key)
      }
    } else if (action !== "list") {
      return json({ error: "Unknown action." }, 400)
    }
    const phones = await deps.list()
    return json({
      ok: true,
      phones: phones.map((p) => ({ ...p, display: formatPhoneKey(p.phone_key) })),
    })
  } catch (error) {
    if (error instanceof MultiPlantSetupError) return json({ error: SETUP_MESSAGE }, 503)
    console.error("multi-plant list update failed")
    return json({ error: "Could not update the list." }, 500)
  }
}
