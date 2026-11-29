import { handleListDemoLeads } from "@/lib/demo-handlers"
import { listDemoLeads } from "@/lib/demo-deps"
import { productionAdminDeps } from "@/lib/admin-deps"
import { createAdminClient } from "@/lib/tech-deps"
import { json } from "@/lib/tech-handlers"

export async function GET(request: Request) {
  const client = createAdminClient()
  if (!client) return json({ error: "Could not load demo leads." }, 503)
  return handleListDemoLeads(request, productionAdminDeps(), () => listDemoLeads(client))
}
