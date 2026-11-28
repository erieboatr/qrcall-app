export type ExistingSignup = { id: string; plant_id: string | null }

export type SignupDecision =
  | { action: 'insert' }
  | { action: 'update'; id: string }
  | { action: 'adopt'; id: string }
  | { action: 'other-plant' }

export type SignupOptions = {
  /** True when the owner approved this number for more than one plant. */
  multiPlantAllowed?: boolean
}

/** Shown when a number that is not approved for more than one plant is already at another plant. */
export const OTHER_PLANT_MESSAGE =
  'This mobile number is already signed up at a different plant. A number can be at only one plant. Use a different mobile number, or ask your plant admin to move you.'

function samePlant(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase()
}

/**
 * Decide what to do when someone signs up with a phone number.
 * `existing` is every technician row that already has this phone (a number the
 * owner approved can have one row per plant).
 * - No row for that phone: add a new technician at this plant.
 * - Row already at this plant: refresh name/language/consent (same as before).
 * - Row with no plant (made by the old /admin page): attach it to this plant.
 * - Rows only at other plants:
 *     - number approved for more than one plant: add a separate technician row
 *       here and leave the other plant's row alone;
 *     - everyone else: do nothing and tell the person (one plant per number).
 */
export function decideSignup(
  existing: ExistingSignup | ExistingSignup[] | null,
  plantId: string,
  options: SignupOptions = {}
): SignupDecision {
  const rows = existing == null ? [] : Array.isArray(existing) ? existing : [existing]
  if (rows.length === 0) return { action: 'insert' }

  const here = rows.find((row) => row.plant_id && samePlant(row.plant_id, plantId))
  if (here) return { action: 'update', id: here.id }

  const noPlant = rows.find((row) => !row.plant_id)
  if (noPlant) return { action: 'adopt', id: noPlant.id }

  if (options.multiPlantAllowed) return { action: 'insert' }
  return { action: 'other-plant' }
}

/** True when a database error is the one-number-one-plant rule saying no. */
export function isOtherPlantError(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false
  const message = (error.message || '').toLowerCase()
  return message.includes('phone_at_other_plant') || message.includes('technicians_phone_key')
}
