import crypto from "crypto"
import { promisify } from "util"

/**
 * Admin and owner sign-in helpers (no database code here, so tests can use them directly).
 *
 * - Passwords are stored only as scrypt hashes: "scrypt$<logN>$<r>$<p>$<salt>$<hash>".
 * - A signed-in admin gets an httpOnly cookie with a short-lived token. The token is
 *   signed with a key DERIVED from TECH_SESSION_SECRET (never typed by a person), so a
 *   technician token can never be used as an admin token and vice versa.
 * - Each plant (and the owner) has a session_version in the database. Changing a
 *   password bumps it, which signs out every browser that used the old password.
 * - `amr` lists how the person proved who they are ("pwd" today). Phase 2 adds "totp"
 *   for the owner's authenticator app without changing the token format.
 */

export const ADMIN_COOKIE = "qrcall_admin"
export const ADMIN_SESSION_MS = 12 * 60 * 60 * 1000
export const ADMIN_LOCK_MS = 15 * 60 * 1000
export const ADMIN_ATTEMPT_LIMIT = 5
export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 128
export const SETUP_CODE_MS = 30 * 60 * 1000

export type AdminKind = "owner" | "plant"
export type AdminAuthMethod = "pwd" | "totp"

export type AdminSession = {
  v: 1
  /** "owner" can manage every plant; "plant" only `pid`. */
  k: AdminKind
  pid: string | null
  /** Must equal the session_version stored for this owner/plant. */
  sv: number
  exp: number
  amr: AdminAuthMethod[]
}

export type AdminNeed = { owner: true } | { plantId: string }

export type AdminCheck =
  | { ok: true; session: AdminSession }
  | { ok: false; status: number; error: string }

/** Decides whether this request is from a signed-in admin allowed to do `need`. */
export type AdminGate = (request: Request, need: AdminNeed) => Promise<AdminCheck>

const PLANT_RE = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/
const KEY_LABEL = "qrcall/admin-session/v1"
const SCRYPT_LOG_N = 15
const SCRYPT_R = 8
const SCRYPT_P = 1
const KEY_LEN = 32
const scryptAsync = promisify(crypto.scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: crypto.ScryptOptions
) => Promise<Buffer>

function b64url(bytes: Buffer): string {
  return bytes.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
}

function b64urlDecode(value: string): Buffer {
  const pad = value.length % 4 === 0 ? "" : "=".repeat(4 - (value.length % 4))
  return Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64")
}

function scryptOptions(logN: number, r: number, p: number): crypto.ScryptOptions {
  const N = 2 ** logN
  return { N, r, p, maxmem: 256 * N * r + 1024 * 1024 }
}

/** Returns a problem to show the person, or null when the password is acceptable. */
export function passwordProblem(password: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`
  if (!password.trim()) return "The password cannot be only spaces."
  return null
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16)
  const hash = await scryptAsync(password, salt, KEY_LEN, scryptOptions(SCRYPT_LOG_N, SCRYPT_R, SCRYPT_P))
  return ["scrypt", SCRYPT_LOG_N, SCRYPT_R, SCRYPT_P, b64url(salt), b64url(hash)].join("$")
}

// Used when there is no stored password, so a wrong plant name takes as long as a wrong password.
let dummyHash: Promise<string> | null = null

export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const parts = (stored || "").split("$")
  const valid =
    parts.length === 6 &&
    parts[0] === "scrypt" &&
    /^\d{1,2}$/.test(parts[1]) &&
    /^\d{1,2}$/.test(parts[2]) &&
    /^\d{1,2}$/.test(parts[3])
  const logN = valid ? Number(parts[1]) : 0
  const r = valid ? Number(parts[2]) : 0
  const p = valid ? Number(parts[3]) : 0
  if (!valid || logN < 10 || logN > 17 || r < 1 || r > 16 || p < 1 || p > 4 || password.length > PASSWORD_MAX) {
    dummyHash ??= hashPassword("qrcall-timing-padding")
    await verifyPassword("x", await dummyHash).catch(() => false)
    return false
  }
  const salt = b64urlDecode(parts[4])
  const expected = b64urlDecode(parts[5])
  if (salt.length < 8 || expected.length !== KEY_LEN) return false
  const actual = await scryptAsync(password, salt, KEY_LEN, scryptOptions(logN, r, p))
  return crypto.timingSafeEqual(actual, expected)
}

/** Setup codes come from SQL as "abcd-ef01-..."; compare without dashes/spaces/case. */
export function normalizeSetupCode(code: string): string {
  return code.toLowerCase().replace(/[^0-9a-f]/g, "")
}

/** Same as the SQL: encode(sha256(convert_to(code, 'UTF8')), 'hex') on the normalized code. */
export function hashSetupCode(code: string): string {
  return crypto.createHash("sha256").update(normalizeSetupCode(code), "utf8").digest("hex")
}

export function setupCodeMatches(code: string, storedHash: string | null | undefined): boolean {
  const normalized = normalizeSetupCode(code)
  if (normalized.length !== 32 || !storedHash || !/^[0-9a-f]{64}$/.test(storedHash)) return false
  return crypto.timingSafeEqual(Buffer.from(hashSetupCode(normalized), "hex"), Buffer.from(storedHash, "hex"))
}

function sessionKey(secret: string): Buffer {
  return crypto.createHmac("sha256", secret).update(KEY_LABEL).digest()
}

export function signAdminSession(
  input: { kind: AdminKind; plantId: string | null; sessionVersion: number; amr?: AdminAuthMethod[] },
  secret: string,
  expiresAtMs: number
): string {
  if (!secret) throw new Error("TECH_SESSION_SECRET is not set")
  if (input.kind === "plant" && (!input.plantId || !PLANT_RE.test(input.plantId))) throw new Error("Invalid plant id")
  if (!Number.isInteger(input.sessionVersion)) throw new Error("Invalid session version")
  const session: AdminSession = {
    v: 1,
    k: input.kind,
    pid: input.kind === "plant" ? input.plantId : null,
    sv: input.sessionVersion,
    exp: expiresAtMs,
    amr: input.amr ?? ["pwd"],
  }
  const body = b64url(Buffer.from(JSON.stringify(session), "utf8"))
  const sig = b64url(crypto.createHmac("sha256", sessionKey(secret)).update(body).digest())
  return `${body}.${sig}`
}

export function verifyAdminSession(
  token: string | null | undefined,
  secret: string | null | undefined,
  now = Date.now()
): AdminSession | null {
  if (!token || !secret || token.length > 2000) return null
  const parts = token.split(".")
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null
  const expected = b64url(crypto.createHmac("sha256", sessionKey(secret)).update(parts[0]).digest())
  const left = Buffer.from(parts[1])
  const right = Buffer.from(expected)
  if (left.length !== right.length || !crypto.timingSafeEqual(left, right)) return null
  try {
    const s = JSON.parse(b64urlDecode(parts[0]).toString("utf8")) as Partial<AdminSession>
    if (s.v !== 1 || (s.k !== "owner" && s.k !== "plant")) return null
    if (s.k === "plant" && (typeof s.pid !== "string" || !PLANT_RE.test(s.pid))) return null
    if (typeof s.sv !== "number" || !Number.isInteger(s.sv)) return null
    if (typeof s.exp !== "number" || !Number.isFinite(s.exp) || s.exp <= now) return null
    // Never trust a token that claims to last longer than a session can.
    if (s.exp > now + ADMIN_SESSION_MS + 60_000) return null
    const amr = Array.isArray(s.amr) ? s.amr.filter((m): m is AdminAuthMethod => m === "pwd" || m === "totp") : []
    if (!amr.includes("pwd")) return null
    return { v: 1, k: s.k, pid: s.k === "plant" ? (s.pid as string) : null, sv: s.sv, exp: s.exp, amr }
  } catch {
    return null
  }
}

export function adminSessionCookie(token: string, secure: boolean): string {
  const maxAge = Math.floor(ADMIN_SESSION_MS / 1000)
  return `${ADMIN_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure ? "; Secure" : ""}`
}

export function clearAdminSessionCookie(secure: boolean): string {
  return `${ADMIN_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure ? "; Secure" : ""}`
}

/**
 * Lockout bookkeeping shared by plant and owner passwords (same rule as technician PINs:
 * 5 wrong tries locks sign-in for 15 minutes).
 */
export function nextFailure(
  record: { failedAttempts: number; lockedUntil: string | null },
  now: number
): { failedAttempts: number; lockedUntil: string | null } {
  const expired = record.lockedUntil && Date.parse(record.lockedUntil) <= now
  const attempts = (expired ? 0 : record.failedAttempts) + 1
  if (attempts >= ADMIN_ATTEMPT_LIMIT) return { failedAttempts: 0, lockedUntil: new Date(now + ADMIN_LOCK_MS).toISOString() }
  return { failedAttempts: attempts, lockedUntil: null }
}

export function isLocked(record: { lockedUntil: string | null }, now: number): boolean {
  return Boolean(record.lockedUntil && Date.parse(record.lockedUntil) > now)
}

/** Blocks admin requests posted from another website (SameSite=Strict already does most of this). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  if (!origin) return true
  let host: string
  try {
    host = new URL(origin).host
  } catch {
    return false
  }
  const hosts = [request.headers.get("x-forwarded-host"), request.headers.get("host")]
    .flatMap((value) => (value ? value.split(",") : []))
    .map((value) => value.trim())
  if (hosts.length === 0) {
    try {
      return new URL(request.url).host === host
    } catch {
      return false
    }
  }
  return hosts.includes(host)
}
