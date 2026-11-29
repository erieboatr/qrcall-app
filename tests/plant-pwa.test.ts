import assert from "node:assert/strict"
import test from "node:test"
import {
  fitInside,
  imageInfo,
  logoProblem,
  logoSourceUrl,
  logoVersion,
  plantIconHref,
  plantManifest,
  plantShortName,
} from "../lib/plant-icons"
import { handlePlantLogo, type PlantLogoDeps } from "../lib/plant-logo"
import { storedPath } from "../lib/plant-logo-deps"

/** Just enough of a PNG for the size check (signature + IHDR). */
function png(width: number, height: number, extra = 0): Uint8Array {
  const bytes = new Uint8Array(33 + extra)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const view = new DataView(bytes.buffer)
  view.setUint32(16, width)
  view.setUint32(20, height)
  return bytes
}

/** Just enough of a JPEG: start, one APP0 segment, then a frame header with the size. */
function jpeg(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(2 + 18 + 19)
  bytes.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
  const sof = 2 + 18
  bytes.set([0xff, 0xc0, 0x00, 0x11, 0x08], sof)
  const view = new DataView(bytes.buffer)
  view.setUint16(sof + 5, height)
  view.setUint16(sof + 7, width)
  return bytes
}

const ppi = { id: "ppi", name: "Produce Packaging Inc.", logo_url: "/ppi-logo.png" }
const demo = { id: "QRcall", name: "QRcall", logo_url: null }

test("each plant gets its own name, start page and id", () => {
  const m = plantManifest(ppi)
  assert.equal(m.name, "Produce Packaging Inc.")
  assert.equal(m.short_name, "PPI")
  assert.equal(m.start_url, "/ppi")
  assert.equal(m.id, "/ppi")
  assert.equal(m.scope, "/")
  assert.equal(m.display, "standalone")
  assert.notEqual(plantManifest(demo).id, m.id)
})

test("a plant with no logo uses the QRcall icons", () => {
  const m = plantManifest(demo)
  assert.equal(m.name, "QRcall")
  assert.deepEqual(
    m.icons?.map((i) => i.src),
    ["/icons/icon-192.png", "/icons/icon-512.png", "/icons/icon-maskable-512.png"],
  )
  assert.equal(plantIconHref(demo, "180.png"), "/apple-touch-icon.png")
})

test("a plant with a logo gets 192, 512 and maskable icons made from it", () => {
  const icons = plantManifest(ppi).icons ?? []
  assert.equal(icons.length, 3)
  assert.match(icons[0].src, /^\/ppi\/icon\/192\.png\?v=[0-9a-f]{8}$/)
  assert.match(icons[1].src, /^\/ppi\/icon\/512\.png\?v=/)
  assert.equal(icons[2].purpose, "maskable")
  assert.match(icons[2].src, /^\/ppi\/icon\/maskable-512\.png\?v=/)
  assert.match(plantIconHref(ppi, "180.png"), /^\/ppi\/icon\/180\.png\?v=/)
})

test("the icon address changes when the logo changes", () => {
  assert.notEqual(logoVersion("https://x/a.png"), logoVersion("https://x/b.png"))
  assert.equal(logoVersion("https://x/a.png"), logoVersion("https://x/a.png"))
})

test("short names fit under a Home Screen icon", () => {
  assert.equal(plantShortName(demo), "QRcall")
  assert.equal(plantShortName(ppi), "PPI")
  assert.equal(plantShortName({ id: "northfield-plant", name: "Northfield Foods Inc." }), "Northfield")
  assert.equal(plantShortName({ id: "acme", name: "Acme Inc" }), "Acme")
  assert.equal(plantShortName({ id: "x", name: "" }), "QRcall")
})

test("image type and size are read from the file itself", () => {
  assert.deepEqual(imageInfo(png(480, 198)), { type: "png", width: 480, height: 198 })
  assert.deepEqual(imageInfo(jpeg(800, 600)), { type: "jpeg", width: 800, height: 600 })
  assert.equal(imageInfo(new TextEncoder().encode("<svg></svg> not a picture at all......")), null)
})

test("logo problems are explained in plain words", () => {
  assert.equal(logoProblem(png(480, 198)), null)
  assert.equal(logoProblem(jpeg(300, 300)), null)
  assert.match(logoProblem(new Uint8Array(0)) ?? "", /Choose/)
  assert.match(logoProblem(png(480, 198, 3 * 1024 * 1024)) ?? "", /2 MB/)
  assert.match(logoProblem(png(32, 32)) ?? "", /too small/)
  assert.match(logoProblem(png(9000, 100)) ?? "", /too large/)
  assert.match(logoProblem(new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>")) ?? "", /PNG or JPG/)
})

test("a logo is shrunk to fit the square without changing its shape", () => {
  assert.deepEqual(fitInside(480, 198, 154), { width: 154, height: 64 })
  assert.deepEqual(fitInside(100, 400, 200), { width: 50, height: 200 })
})

test("only our own site and our Supabase storage are trusted logo sources", () => {
  const site = "https://www.qrcall.app"
  const supabase = "https://abc.supabase.co"
  assert.equal(logoSourceUrl("/ppi-logo.png", site, supabase)?.toString(), "https://www.qrcall.app/ppi-logo.png")
  assert.equal(
    logoSourceUrl("https://abc.supabase.co/storage/v1/object/public/plant-logos/ppi/logo-1.png", site, supabase)?.host,
    "abc.supabase.co",
  )
  assert.equal(logoSourceUrl("https://evil.example/x.png", site, supabase), null)
  assert.equal(logoSourceUrl("//evil.example/x.png", site, supabase), null)
  assert.equal(logoSourceUrl("http://169.254.169.254/latest", site, supabase), null)
  assert.equal(logoSourceUrl(null, site, supabase), null)
})

test("stored logo path is found only for pictures this feature stored", () => {
  assert.equal(
    storedPath("https://abc.supabase.co/storage/v1/object/public/plant-logos/ppi/logo-1.png"),
    "ppi/logo-1.png",
  )
  assert.equal(storedPath("/ppi-logo.png"), null)
})

type Calls = { uploaded: string[]; saved: (string | null)[]; discarded: string[] }

function fakeDeps(current: string | null = "/ppi-logo.png"): { deps: PlantLogoDeps; calls: Calls } {
  const calls: Calls = { uploaded: [], saved: [], discarded: [] }
  const deps: PlantLogoDeps = {
    // Stands in for the plant admin sign-in: tests pass "adminSecret" as a header.
    adminGate: async (request, need) => {
      const who = request.headers.get("x-test-admin")
      if (who === "setup-missing") return { ok: false, status: 503, error: "not set up" }
      if (who !== "right-secret") return { ok: false, status: 401, error: "Sign in" }
      assert.deepEqual(need, { plantId: request.headers.get("x-test-plant") })
      return { ok: true, session: { v: 1, k: "plant", pid: "ppi", sv: 1, exp: Date.now() + 1000, amr: ["pwd"] } }
    },
    plantExists: async (id) => id === "ppi",
    currentLogo: async () => current,
    upload: async (plantId, _bytes, ext) => {
      calls.uploaded.push(`${plantId}.${ext}`)
      return `https://abc.supabase.co/storage/v1/object/public/plant-logos/${plantId}/logo-9.${ext}`
    },
    saveLogo: async (_id, url) => {
      calls.saved.push(url)
    },
    discard: async (url) => {
      calls.discarded.push(url)
    },
  }
  return { deps, calls }
}

function post(fields: Record<string, string>, file?: Uint8Array, name = "logo.png") {
  const form = new FormData()
  const headers: Record<string, string> = {}
  for (const [k, v] of Object.entries(fields)) {
    if (k === "adminSecret") headers["x-test-admin"] = v
    else form.set(k, v)
  }
  headers["x-test-plant"] = fields.plantId ?? ""
  if (file) form.set("file", new File([file as BlobPart], name))
  return new Request("http://localhost/api/plant/logo", { method: "POST", body: form, headers })
}

test("logo upload needs a plant admin sign-in", async () => {
  const { deps, calls } = fakeDeps()
  const res = await handlePlantLogo(post({ plantId: "ppi", adminSecret: "wrong" }, png(480, 198)), deps)
  assert.equal(res.status, 401)
  assert.deepEqual(calls.uploaded, [])
  assert.deepEqual(calls.saved, [])
})

test("logo upload is refused when admin sign-in is not set up", async () => {
  const { deps } = fakeDeps()
  const res = await handlePlantLogo(post({ plantId: "ppi", adminSecret: "setup-missing" }, png(480, 198)), deps)
  assert.equal(res.status, 503)
})

test("a good PNG is stored, saved on the plant, and the old logo is cleaned up", async () => {
  const { deps, calls } = fakeDeps("https://abc.supabase.co/storage/v1/object/public/plant-logos/ppi/logo-1.png")
  const res = await handlePlantLogo(post({ plantId: "ppi", adminSecret: "right-secret" }, png(480, 198)), deps)
  assert.equal(res.status, 200)
  const body = (await res.json()) as { ok: boolean; logoUrl: string }
  assert.equal(body.ok, true)
  assert.match(body.logoUrl, /plant-logos\/ppi\/logo-9\.png$/)
  assert.deepEqual(calls.uploaded, ["ppi.png"])
  assert.deepEqual(calls.saved, [body.logoUrl])
  assert.deepEqual(calls.discarded, ["https://abc.supabase.co/storage/v1/object/public/plant-logos/ppi/logo-1.png"])
})

test("a JPG is stored as .jpg", async () => {
  const { deps, calls } = fakeDeps(null)
  const res = await handlePlantLogo(post({ plantId: "ppi", adminSecret: "right-secret" }, jpeg(600, 600), "x.jpeg"), deps)
  assert.equal(res.status, 200)
  assert.deepEqual(calls.uploaded, ["ppi.jpg"])
})

test("a renamed non-picture is rejected even if it is called logo.png", async () => {
  const { deps, calls } = fakeDeps()
  const fake = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg' onload='alert(1)'></svg>")
  const res = await handlePlantLogo(post({ plantId: "ppi", adminSecret: "right-secret" }, fake), deps)
  assert.equal(res.status, 400)
  assert.deepEqual(calls.saved, [])
})

test("logo upload for an unknown plant is refused", async () => {
  const { deps, calls } = fakeDeps()
  const res = await handlePlantLogo(post({ plantId: "nope", adminSecret: "right-secret" }, png(480, 198)), deps)
  assert.equal(res.status, 404)
  assert.deepEqual(calls.uploaded, [])
})

test("removing a logo clears it and deletes the stored picture", async () => {
  const stored = "https://abc.supabase.co/storage/v1/object/public/plant-logos/ppi/logo-1.png"
  const { deps, calls } = fakeDeps(stored)
  const res = await handlePlantLogo(post({ action: "remove", plantId: "ppi", adminSecret: "right-secret" }), deps)
  assert.equal(res.status, 200)
  assert.deepEqual(calls.saved, [null])
  assert.deepEqual(calls.discarded, [stored])
})
