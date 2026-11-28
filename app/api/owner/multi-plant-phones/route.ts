import { handleMultiPlantPhones } from "@/lib/multi-plant"
import { productionMultiPlantDeps } from "@/lib/multi-plant-deps"

export async function POST(request: Request) {
  return handleMultiPlantPhones(request, productionMultiPlantDeps())
}
