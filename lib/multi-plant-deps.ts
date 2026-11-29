import { productionAdminGate } from "./admin-deps"
import { createAdminClient } from "./tech-deps"
import { MultiPlantSetupError, type MultiPlantDeps, type MultiPlantPhone } from "./multi-plant"

function check(error: { message?: string; code?: string } | null) {
  if (!error) return
  const text = `${error.code ?? ""} ${error.message ?? ""}`.toLowerCase()
  if (text.includes("multi_plant_phones") || text.includes("42p01") || text.includes("schema cache")) {
    throw new MultiPlantSetupError(error.message)
  }
  throw new Error(error.message)
}

export function productionMultiPlantDeps(): MultiPlantDeps {
  const client = createAdminClient()
  const db = () => {
    if (!client) throw new MultiPlantSetupError("SUPABASE_SERVICE_ROLE_KEY missing")
    return client
  }
  return {
    adminGate: productionAdminGate(),
    async list() {
      const { data, error } = await db()
        .from("multi_plant_phones")
        .select("phone_key, label, created_at")
        .order("created_at")
      check(error)
      return (data ?? []) as MultiPlantPhone[]
    },
    async add(phoneKey, label) {
      const { error } = await db()
        .from("multi_plant_phones")
        .upsert({ phone_key: phoneKey, label }, { onConflict: "phone_key" })
      check(error)
    },
    async remove(phoneKey) {
      const { error } = await db().from("multi_plant_phones").delete().eq("phone_key", phoneKey)
      check(error)
    },
  }
}
