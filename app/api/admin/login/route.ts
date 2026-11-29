import { handleAdminLogin } from "@/lib/admin-handlers"
import { productionAdminDeps } from "@/lib/admin-deps"

export async function POST(request: Request) {
  return handleAdminLogin(request, productionAdminDeps())
}
