import { adminSecretMatches } from "./tech-auth"
import { json } from "./tech-handlers"
import { imageInfo, logoProblem, MAX_LOGO_BYTES } from "./plant-icons"

export class PlantLogoSetupError extends Error {}

export type PlantLogoDeps = {
  secret: string | null
  /** True if a plant with exactly this id exists. */
  plantExists: (plantId: string) => Promise<boolean>
  /** The plant's current logo address (null if none). */
  currentLogo: (plantId: string) => Promise<string | null>
  /** Stores the picture and returns its public address. */
  upload: (plantId: string, bytes: Uint8Array, extension: "png" | "jpg") => Promise<string>
  /** Saves the plant's logo address (null = no logo). */
  saveLogo: (plantId: string, url: string | null) => Promise<void>
  /** Best-effort: deletes a picture this feature stored earlier. Never throws. */
  discard: (url: string) => Promise<void>
}

const PLANT_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/

const SETUP_MESSAGE =
  "Plant logos are not set up yet. Run the plant logo SQL in Supabase and make sure TECH_SESSION_SECRET and SUPABASE_SERVICE_ROLE_KEY are set in Vercel."

/**
 * Plant admin: upload or remove the plant's logo.
 * multipart/form-data: action ("upload" | "remove"), plantId, adminSecret, and file (for upload).
 * adminSecret must equal TECH_SESSION_SECRET, the same secret the Technician PINs section uses.
 */
export async function handlePlantLogo(request: Request, deps: PlantLogoDeps): Promise<Response> {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json({ error: "Expected a form with a picture." }, 400)
  }
  if (!deps.secret) return json({ error: SETUP_MESSAGE }, 503)

  const adminSecret = typeof form.get("adminSecret") === "string" ? (form.get("adminSecret") as string) : ""
  if (!adminSecretMatches(adminSecret, deps.secret)) {
    return json({ error: "That session secret is not valid." }, 401)
  }

  const plantId = typeof form.get("plantId") === "string" ? (form.get("plantId") as string) : ""
  if (!PLANT_RE.test(plantId)) return json({ error: "Unknown plant." }, 400)
  const action = typeof form.get("action") === "string" ? (form.get("action") as string) : "upload"
  if (action !== "upload" && action !== "remove") return json({ error: "Unknown action." }, 400)

  try {
    if (!(await deps.plantExists(plantId))) return json({ error: "Unknown plant." }, 404)
    const previous = await deps.currentLogo(plantId)

    if (action === "remove") {
      await deps.saveLogo(plantId, null)
      if (previous) await deps.discard(previous)
      return json({ ok: true, logoUrl: null, message: "Logo removed. QRcall's logo is used again." })
    }

    const file = form.get("file")
    if (!file || typeof file === "string") return json({ error: "Choose a PNG or JPG picture first." }, 400)
    const upload = file as File
    // Check the size before reading the whole file.
    if (upload.size > MAX_LOGO_BYTES) {
      return json({ error: "That picture is bigger than 2 MB. Choose a smaller one." }, 400)
    }
    const bytes = new Uint8Array(await upload.arrayBuffer())
    const problem = logoProblem(bytes)
    if (problem) return json({ error: problem }, 400)
    const info = imageInfo(bytes)!

    const url = await deps.upload(plantId, bytes, info.type === "png" ? "png" : "jpg")
    await deps.saveLogo(plantId, url)
    if (previous && previous !== url) await deps.discard(previous)
    return json({ ok: true, logoUrl: url, message: "Logo saved. It now shows on your plant pages." })
  } catch (error) {
    if (error instanceof PlantLogoSetupError) return json({ error: SETUP_MESSAGE }, 503)
    console.error("plant logo update failed")
    return json({ error: "Could not save the logo." }, 500)
  }
}
