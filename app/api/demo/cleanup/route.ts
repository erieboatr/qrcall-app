import { handleClearOldDemoCalls } from "@/lib/demo-handlers"
import { clearOldDemoCalls } from "@/lib/demo-deps"
import { createAdminClient } from "@/lib/tech-deps"

export async function GET() {
  const client = createAdminClient()
  if (!client) return handleClearOldDemoCalls(async () => undefined)
  return handleClearOldDemoCalls(() => clearOldDemoCalls(client))
}
