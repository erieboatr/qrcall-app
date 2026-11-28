export type ExistingSignup = { id: string; plant_id: string | null }

export type SignupDecision =
  | { action: 'insert' }
  | { action: 'update'; id: string }
  | { action: 'adopt'; id: string }
  | { action: 'other-plant' }

/**
 * Decide what to do when someone signs up with a phone number.
 * - No row for that phone: add a new technician at this plant.
 * - Row already at this plant: refresh name/language/consent (same as before).
 * - Row with no plant (made by the old /admin page): attach it to this plant.
 * - Row at a different plant: do nothing and tell the person. A phone number
 *   can belong to one plant only, and a silent "success" hid this before.
 */
export function decideSignup(
  existing: ExistingSignup | null,
  plantId: string
): SignupDecision {
  if (!existing) return { action: 'insert' }
  if (!existing.plant_id) return { action: 'adopt', id: existing.id }
  if (existing.plant_id.toLowerCase() === plantId.toLowerCase()) return { action: 'update', id: existing.id }
  return { action: 'other-plant' }
}
