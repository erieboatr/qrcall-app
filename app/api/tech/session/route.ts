import { connection } from "next/server"
import { productionTechDeps } from "@/lib/tech-deps"
import { handleTechSession } from "@/lib/tech-handlers"

export async function GET(request: Request) {
  // Always answer per request (never a copy made at build time): it depends on the cookie.
  await connection()
  return handleTechSession(request, productionTechDeps())
}
