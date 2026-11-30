import { handleDemoSubmit } from "@/lib/demo-handlers"
import { productionDemoDeps } from "@/lib/demo-deps"

export async function POST(request: Request) {
  return handleDemoSubmit(request, productionDemoDeps())
}
