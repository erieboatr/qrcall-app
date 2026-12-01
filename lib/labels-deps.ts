import { checkAdmin, type AdminDeps } from "./admin-handlers"
import { productionAdminDeps } from "./admin-deps"
import { createAdminClient } from "./tech-deps"
import { missingAssetCodeColumn } from "./equipment"

export type EquipmentRow = { id: string; name: string | null; location: string | null; asset_code?: string | null }

/**
 * May the person with these request headers print labels for this plant?
 * Same rule as every admin change: the owner, or that plant's admin (signed in
 * at /<plant>/admin within the last 12 hours).
 */
export async function canPrintLabels(
  plantId: string,
  headers: { get(name: string): string | null },
  deps: AdminDeps = productionAdminDeps()
): Promise<{ ok: true } | { ok: false; error: string }> {
  const copy = new Headers()
  for (const name of ["cookie", "origin", "host", "x-forwarded-host"]) {
    const value = headers.get(name)
    if (value) copy.set(name, value)
  }
  const check = await checkAdmin(new Request("https://www.qrcall.app/labels", { headers: copy }), deps, { plantId })
  return check.ok ? { ok: true } : { ok: false, error: check.error }
}

/** The plant's equipment, read with the server key (read only). */
export async function listEquipment(plantId: string): Promise<EquipmentRow[]> {
  const client = createAdminClient()
  if (!client) throw new Error("SUPABASE_SERVICE_ROLE_KEY missing")
  const read = (columns: string) =>
    client
      .from("equipment")
      .select(columns)
      .eq("plant_id", plantId)
      .order("location", { ascending: true, nullsFirst: false })
      .order("name", { ascending: true })
  let { data, error } = await read("id, name, location, asset_code")
  // Before the asset-code SQL is run, the column is missing: still print labels without it.
  if (error && missingAssetCodeColumn(error)) ({ data, error } = await read("id, name, location"))
  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as EquipmentRow[]
}
