import { sameOrigin } from "./admin-auth"
import { checkAdmin, type AdminDeps } from "./admin-handlers"
import { clientIp, parseDemoSubmit, submitDemoCall, type DemoSubmitDeps } from "./demo"
import { json } from "./tech-handlers"

export async function handleDemoSubmit(request: Request, deps: DemoSubmitDeps | null): Promise<Response> {
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405)
  if (!sameOrigin(request)) return json({ error: "That request came from another website." }, 403)
  if (!deps) return json({ error: "The demo is not set up yet." }, 503)
  let body: Record<string, unknown>
  try {
    const value = (await request.json()) as unknown
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return json({ error: "Expected a JSON body." }, 400)
    }
    body = value as Record<string, unknown>
  } catch {
    return json({ error: "Expected a JSON body." }, 400)
  }
  const result = await submitDemoCall(parseDemoSubmit(body), deps, clientIp(request))
  if (!result.ok) return json({ error: result.error }, result.status)
  return json({ ok: true, alertText: result.alertText })
}

export async function handleListDemoLeads(request: Request, admin: AdminDeps, list: () => Promise<unknown[]>): Promise<Response> {
  const check = await checkAdmin(request, admin, { owner: true })
  if (!check.ok) return json({ error: check.error }, check.status)
  try {
    const leads = await list()
    return json({ leads })
  } catch {
    console.error("list demo leads failed")
    return json({ error: "Could not load demo leads." }, 500)
  }
}

export async function handleClearOldDemoCalls(clear: () => Promise<unknown>): Promise<Response> {
  try {
    await clear()
    return json({ ok: true })
  } catch {
    // Clearing is best-effort; a failure should not break the demo page.
    console.error("clear old demo calls failed")
    return json({ ok: true })
  }
}
