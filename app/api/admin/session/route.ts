import { connection } from "next/server"
import { handleAdminSession } from "@/lib/admin-handlers"
import { productionAdminDeps } from "@/lib/admin-deps"

export async function GET(request: Request) {
  // Always answer per request (never a copy made at build time): it depends on the cookie.
  await connection()
  return handleAdminSession(request, productionAdminDeps())
}
