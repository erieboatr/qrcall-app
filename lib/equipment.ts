/** Equipment fields shared by the admin pages, the label printer and the call form. */

export type EquipmentInput = {
  name: string
  location: string | null
  asset_code: string | null
}

export type EquipmentRecord = EquipmentInput & { id: string }

export const EQUIPMENT_NAME_MAX = 120
export const EQUIPMENT_LOCATION_MAX = 120
export const ASSET_CODE_MAX = 60

const squash = (value: unknown) => (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "")

/**
 * Clean an asset code from a form or a QR link. Blank means none.
 * PPI's first stickers were made from a spreadsheet that wrote numbers as "323.0",
 * so a whole number followed by ".0" is shown and saved as "323".
 */
export function cleanAssetCode(value: unknown): string | null {
  let code = squash(value)
  if (/^\d+\.0+$/.test(code)) code = code.replace(/\.0+$/, "")
  code = code.slice(0, ASSET_CODE_MAX).trim()
  return code || null
}

/** Validate equipment fields from an admin form. Returns the cleaned row or a message. */
export function cleanEquipmentInput(body: Record<string, unknown>): { ok: true; value: EquipmentInput } | { ok: false; error: string } {
  const name = squash(body.name).slice(0, EQUIPMENT_NAME_MAX).trim()
  const location = squash(body.location).slice(0, EQUIPMENT_LOCATION_MAX).trim()
  if (!name) return { ok: false, error: "Enter the equipment name." }
  const raw = squash(body.assetCode ?? body.asset_code)
  if (raw.length > ASSET_CODE_MAX) return { ok: false, error: `Keep the asset code to ${ASSET_CODE_MAX} characters.` }
  return { ok: true, value: { name, location: location || null, asset_code: cleanAssetCode(raw) } }
}

/** True for the database error you get before the asset-code SQL has been run. */
export function missingAssetCodeColumn(error: { message?: string; code?: string } | null | undefined): boolean {
  if (!error) return false
  const text = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase()
  return text.includes("asset_code") && (text.includes("42703") || text.includes("pgrst204") || text.includes("does not exist") || text.includes("could not find"))
}
