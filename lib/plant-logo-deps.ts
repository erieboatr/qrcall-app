import { productionAdminGate } from "./admin-deps"
import { createAdminClient } from "./tech-deps"
import { PlantLogoSetupError, type PlantLogoDeps } from "./plant-logo"

export const PLANT_LOGO_BUCKET = "plant-logos"

function requireDb() {
  const db = createAdminClient()
  if (!db) throw new PlantLogoSetupError("SUPABASE_SERVICE_ROLE_KEY is missing or is not a service-role key.")
  return db
}

/** The file path inside the bucket for an address this feature created, else null. */
export function storedPath(url: string): string | null {
  const marker = `/object/public/${PLANT_LOGO_BUCKET}/`
  const at = url.indexOf(marker)
  return at === -1 ? null : decodeURIComponent(url.slice(at + marker.length).split("?")[0])
}

export function productionPlantLogoDeps(): PlantLogoDeps {
  return {
    adminGate: productionAdminGate(),
    async plantExists(plantId) {
      const { data, error } = await requireDb().from("plants").select("id").eq("id", plantId).maybeSingle()
      if (error) throw new Error(error.message)
      return Boolean(data)
    },
    async currentLogo(plantId) {
      const { data, error } = await requireDb().from("plants").select("logo_url").eq("id", plantId).maybeSingle()
      if (error) throw new Error(error.message)
      return typeof data?.logo_url === "string" ? data.logo_url : null
    },
    async upload(plantId, bytes, extension) {
      const db = requireDb()
      // A new name each time, so phones and the CDN never show an old copy.
      const path = `${plantId}/logo-${Date.now()}.${extension}`
      const { error } = await db.storage.from(PLANT_LOGO_BUCKET).upload(path, bytes, {
        contentType: extension === "png" ? "image/png" : "image/jpeg",
        cacheControl: "31536000",
        upsert: false,
      })
      if (error) {
        if (/bucket not found/i.test(error.message)) throw new PlantLogoSetupError(error.message)
        throw new Error(error.message)
      }
      return db.storage.from(PLANT_LOGO_BUCKET).getPublicUrl(path).data.publicUrl
    },
    async saveLogo(plantId, url) {
      const { data, error } = await requireDb().from("plants").update({ logo_url: url }).eq("id", plantId).select("id")
      if (error) throw new Error(error.message)
      if (!data || data.length === 0) throw new Error("plant not updated")
    },
    async discard(url) {
      try {
        const path = storedPath(url)
        if (path) await requireDb().storage.from(PLANT_LOGO_BUCKET).remove([path])
      } catch {
        // Leaving an unused picture behind is harmless.
      }
    },
  }
}
