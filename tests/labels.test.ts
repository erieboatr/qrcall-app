import assert from "node:assert/strict"
import test from "node:test"
import { ADMIN_COOKIE, ADMIN_SESSION_MS, signAdminSession } from "../lib/admin-auth"
import type { AdminDeps } from "../lib/admin-handlers"
import {
  buildLabelItems,
  equipmentCallUrl,
  LABEL_FORMATS,
  labelFormat,
  labelQr,
  nameFontPt,
  snapQrInches,
} from "../lib/labels"
import { canPrintLabels } from "../lib/labels-deps"
import { encodeQr, qrPath, QR_QUIET_ZONE } from "../lib/qr"

// ---------- QR encoder ----------

function hasFinder(m: boolean[][], x0: number, y0: number) {
  for (let y = 0; y < 7; y++) {
    for (let x = 0; x < 7; x++) {
      const ring = Math.max(Math.abs(x - 3), Math.abs(y - 3))
      if (m[y0 + y][x0 + x] !== (ring !== 2)) return false
    }
  }
  return true
}

test("QR codes are square, the right version size, with three finder patterns", () => {
  for (const [text, size] of [
    ["hello", 21],
    [equipmentCallUrl("ppi", "Urschel OV", "Pit Room"), 37],
    ["x".repeat(400), 77],
  ] as const) {
    const m = encodeQr(text)
    assert.equal(m.length, size, text.slice(0, 20))
    assert.ok(m.every((row) => row.length === size))
    assert.ok(hasFinder(m, 0, 0) && hasFinder(m, size - 7, 0) && hasFinder(m, 0, size - 7))
    // timing pattern
    for (let i = 8; i < size - 8; i++) assert.equal(m[6][i], i % 2 === 0)
  }
})

test("the SVG path covers exactly the dark modules, shifted by the 4-module quiet zone", () => {
  const m = encodeQr("https://www.qrcall.app/call?plant=ppi&equip=Filler")
  const grid = Array.from({ length: m.length + 8 }, () => Array<boolean>(m.length + 8).fill(false))
  for (const [, x, y, w] of qrPath(m).matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
    for (let i = 0; i < Number(w); i++) grid[Number(y)][Number(x) + i] = true
  }
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid.length; x++) {
      const inside = m[y - QR_QUIET_ZONE]?.[x - QR_QUIET_ZONE] ?? false
      assert.equal(grid[y][x], inside, `module ${x},${y}`)
    }
  }
})

// ---------- sizes ----------

test("printed QR sizes use whole printer dots per module and stay under the max", () => {
  const qr = labelQr(equipmentCallUrl("ppi", "Urschel TransLicer", "Pit Room"))
  for (const spec of LABEL_FORMATS) {
    const { inches, dotsPerModule } = snapQrInches(qr.total, spec.maxQrInches, spec.dpi)
    assert.ok(Number.isInteger(dotsPerModule) && dotsPerModule >= 1)
    assert.ok(inches <= spec.maxQrInches + 1e-9, spec.id)
    assert.ok(inches >= spec.maxQrInches * 0.8, `${spec.id} QR should be close to the max size`)
    if (spec.onePerPage) {
      assert.ok(inches < Math.min(spec.widthIn!, spec.heightIn!), `${spec.id} QR fits the page`)
    }
  }
  assert.equal(snapQrInches(45, 1.75, 203).dotsPerModule, 7)
})

test("label formats: Zebra sizes, letter default, unknown values fall back to letter", () => {
  assert.equal(labelFormat(undefined).id, "letter")
  assert.equal(labelFormat("nope").id, "letter")
  assert.equal(labelFormat(["label-4x6"]).id, "label-4x6")
  assert.match(labelFormat("label-3x2").page, /size: 3in 2in; margin: 0;/)
  assert.match(labelFormat("label-4x6").page, /size: 4in 6in; margin: 0;/)
  assert.match(labelFormat("full-page").page, /size: letter portrait; margin: 0;/)
  assert.equal(labelFormat("label-3x2").dpi, 203)
})

// ---------- content ----------

test("each QR opens the call form for that machine", () => {
  const url = new URL(equipmentCallUrl("ppi", " Urschel OV ", "Pit Room"))
  assert.equal(url.origin + url.pathname, "https://www.qrcall.app/call")
  assert.equal(url.searchParams.get("plant"), "ppi")
  assert.equal(url.searchParams.get("equip"), "Urschel OV")
  assert.equal(url.searchParams.get("loc"), "Pit Room")
  assert.equal(new URL(equipmentCallUrl("ppi", "Evaporator #3 & fan", null)).searchParams.get("equip"), "Evaporator #3 & fan")
  assert.equal(new URL(equipmentCallUrl("ppi", "Filler", "  ")).searchParams.has("loc"), false)
})

test("equipment without a name is skipped", () => {
  const items = buildLabelItems("ppi", [
    { id: "a", name: "Filler", location: "Line 1" },
    { id: "b", name: "  ", location: "Line 2" },
    { id: "c", name: null, location: null },
  ])
  assert.deepEqual(items.map((i) => i.id), ["a"])
  assert.ok(items[0].qr.path.length > 0)
})

test("long names shrink but never below about half size", () => {
  assert.equal(nameFontPt("Filler", 30, 16), 30)
  assert.ok(nameFontPt("Evaporator 12 North Freezer Room", 30, 16) < 30)
  assert.ok(nameFontPt("x".repeat(200), 30, 16) >= 16)
})

// ---------- who can open the label page ----------

const SECRET = "test-session-secret"
const NOW = Date.parse("2026-12-01T12:00:00Z")

function deps(): AdminDeps {
  return {
    secret: SECRET,
    secureCookies: true,
    now: () => NOW,
    async getPlantAdmin(id: string) {
      return id === "ppi" ? { hash: "scrypt$x", sessionVersion: 3, failedAttempts: 0, lockedUntil: null } : null
    },
    async getOwner() {
      return { hash: "scrypt$y", sessionVersion: 1, failedAttempts: 0, lockedUntil: null, setupCodeHash: null, setupCodeExpiresAt: null, totpEnabled: false }
    },
  } as unknown as AdminDeps
}

function cookieFor(kind: "owner" | "plant", plantId: string | null, sessionVersion: number) {
  const token = signAdminSession({ kind, plantId, sessionVersion }, SECRET, NOW + ADMIN_SESSION_MS)
  return new Headers({ cookie: `${ADMIN_COOKIE}=${encodeURIComponent(token)}`, host: "www.qrcall.app" })
}

test("only that plant's admin or the owner can open the label page", async () => {
  assert.equal((await canPrintLabels("ppi", new Headers(), deps())).ok, false)
  assert.equal((await canPrintLabels("ppi", cookieFor("plant", "ppi", 3), deps())).ok, true)
  assert.equal((await canPrintLabels("acme", cookieFor("plant", "ppi", 3), deps())).ok, false)
  assert.equal((await canPrintLabels("ppi", cookieFor("plant", "ppi", 2), deps())).ok, false, "old password session")
  assert.equal((await canPrintLabels("acme", cookieFor("owner", null, 1), deps())).ok, true)
})

test("asset codes go in the QR link as id (old PPI sticker format) and print as #code", () => {
  const url = new URL(equipmentCallUrl("ppi", "CVP Bag sealer", "FC Processing", " 323.0 "))
  assert.deepEqual([...url.searchParams.keys()], ["plant", "equip", "id", "loc"])
  assert.equal(url.searchParams.get("id"), "323")
  assert.equal(new URL(equipmentCallUrl("acme", "Press", null, "AB-12/7")).searchParams.get("id"), "AB-12/7")
  assert.equal(new URL(equipmentCallUrl("ppi", "Filler", "Repack", "  ")).searchParams.has("id"), false)
  assert.equal(new URL(equipmentCallUrl("ppi", "Filler", "Repack", null)).searchParams.has("id"), false)

  const items = buildLabelItems("ppi", [
    { id: "a", name: "CVP Bag sealer", location: "FC Processing", asset_code: "323" },
    { id: "b", name: "Door Foamer # 3", location: "Finished Goods Man Door NE", asset_code: null },
    { id: "c", name: "Galaxy #2", location: "Maintenance" },
  ])
  assert.deepEqual(items.map((i) => i.assetCode), ["323", null, null])
  assert.equal(new URL(items[0].url).searchParams.get("id"), "323")
  assert.equal(new URL(items[1].url).searchParams.has("id"), false)
})
