import { OTHER_PLANT_MESSAGE, decideSignup, isOtherPlantError, type ExistingSignup } from './tech-signup'

type DbError = { code?: string; message?: string } | null

/**
 * The few Supabase calls used to put a technician at a plant. Kept small so
 * tests can pass a fake instead of a real database.
 */
export type JoinDb = {
  findByPhone: (phone: string) => Promise<{ data: ExistingSignup[] | null; error: DbError }>
  isMultiPlantPhone: (phone: string) => Promise<boolean>
  update: (id: string, values: Record<string, unknown>) => Promise<{ error: DbError }>
  insert: (values: Record<string, unknown>) => Promise<{ error: DbError }>
}

export type JoinInput = {
  name: string
  phone: string
  plantId: string
  language?: string
  smsConsent?: boolean
  /** Admin "add technician": never change a row that is already at this plant. */
  addOnly?: boolean
}

export type JoinResult =
  | { ok: true; action: 'insert' | 'update' | 'adopt'; multiPlant: boolean }
  | { ok: false; reason: 'other-plant' | 'already-here' | 'error'; message: string }

/**
 * Sign up / add a technician at a plant, honoring the one-plant rule and the
 * owner's list of numbers allowed at more than one plant.
 * The database trigger enforces the same rule, so this is the friendly front door.
 */
export async function joinPlant(db: JoinDb, input: JoinInput): Promise<JoinResult> {
  // Same as before: if the lookup fails, carry on as if the number is new and
  // let the database's own rules accept or refuse the insert.
  const found = await db.findByPhone(input.phone)
  const rows = found.data ?? []

  let decision = decideSignup(rows, input.plantId)
  let multiPlant = false
  if (decision.action === 'other-plant') {
    // Only ask about the exception when the number really is at another plant.
    multiPlant = await db.isMultiPlantPhone(input.phone)
    decision = decideSignup(rows, input.plantId, { multiPlantAllowed: multiPlant })
  }

  if (decision.action === 'other-plant') {
    return { ok: false, reason: 'other-plant', message: OTHER_PLANT_MESSAGE }
  }

  if (input.addOnly && decision.action === 'update') {
    return { ok: false, reason: 'already-here', message: 'That mobile number is already a technician at this plant.' }
  }

  const profile: Record<string, unknown> = {
    name: input.name,
    active: true,
    ...(input.language ? { language: input.language } : {}),
    ...(input.smsConsent ? { sms_consent: true } : {}),
  }

  const { error } =
    decision.action === 'insert'
      ? await db.insert({ ...profile, phone: input.phone, plant_id: input.plantId })
      : await db.update(decision.id, {
          ...profile,
          ...(decision.action === 'adopt' ? { plant_id: input.plantId } : {}),
        })

  if (error) {
    if (isOtherPlantError(error)) return { ok: false, reason: 'other-plant', message: OTHER_PLANT_MESSAGE }
    return { ok: false, reason: 'error', message: error.message || 'Could not save.' }
  }
  return { ok: true, action: decision.action, multiPlant: decision.action === 'insert' && multiPlant }
}

/** Wire joinPlant to a supabase-js client (browser anon key is fine). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function supabaseJoinDb(client: any): JoinDb {
  return {
    async findByPhone(phone) {
      const { data, error } = await client.from('technicians').select('id, plant_id').eq('phone', phone)
      return { data: (data as ExistingSignup[] | null) ?? null, error }
    },
    async isMultiPlantPhone(phone) {
      // Before the multi-plant SQL is run this function does not exist: treat as "no".
      const { data, error } = await client.rpc('is_multi_plant_phone', { p_phone: phone })
      return !error && data === true
    },
    async update(id, values) {
      const { error } = await client.from('technicians').update(values).eq('id', id)
      return { error }
    },
    async insert(values) {
      const { error } = await client.from('technicians').insert(values)
      return { error }
    },
  }
}
