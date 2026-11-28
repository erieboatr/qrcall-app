import { handlePlantLogo } from "@/lib/plant-logo"
import { productionPlantLogoDeps } from "@/lib/plant-logo-deps"

export async function POST(request: Request) {
  return handlePlantLogo(request, productionPlantLogoDeps())
}
