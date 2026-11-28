import assert from "node:assert/strict"
import { readFileSync, existsSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import manifest from "../app/manifest"

const root = path.resolve(__dirname, "..")

function pngSize(file: string) {
  const buf = readFileSync(path.join(root, file))
  assert.equal(buf.subarray(1, 4).toString(), "PNG", `${file} is a PNG`)
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) }
}

test("manifest has the fields Android needs to install the app", () => {
  const m = manifest()
  assert.equal(m.name, "QRcall")
  assert.equal(m.short_name, "QRcall")
  assert.equal(m.display, "standalone")
  assert.equal(m.start_url, "/")
  assert.equal(m.scope, "/")
  assert.equal(m.theme_color, "#ffffff")
  assert.equal(m.background_color, "#ffffff")
})

test("manifest icons include 192, 512 and a maskable 512, and the files are the right size", () => {
  const icons = manifest().icons ?? []
  const find = (sizes: string, purpose: string) =>
    icons.find((i) => i.sizes === sizes && (i.purpose ?? "any") === purpose)
  for (const [sizes, purpose] of [
    ["192x192", "any"],
    ["512x512", "any"],
    ["512x512", "maskable"],
  ] as const) {
    const icon = find(sizes, purpose)
    assert.ok(icon, `icon ${sizes} ${purpose}`)
    assert.equal(icon.type, "image/png")
    const file = path.join("public", icon.src)
    assert.ok(existsSync(path.join(root, file)), `${file} exists`)
    const [w, h] = sizes.split("x").map(Number)
    assert.deepEqual(pngSize(file), { width: w, height: h })
  }
})

test("iPhone Home Screen icons are 180x180", () => {
  assert.deepEqual(pngSize("public/apple-touch-icon.png"), { width: 180, height: 180 })
  assert.deepEqual(pngSize("app/apple-icon.png"), { width: 180, height: 180 })
})

test("service worker never caches live data", () => {
  const sw = readFileSync(path.join(root, "public/sw.js"), "utf8")
  assert.ok(!/cache\.put|cache\.addAll|caches\.put/.test(sw), "does not store pages or data")
  assert.ok(!/supabase|\/api\//i.test(sw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "")), "never touches API or Supabase")
  assert.match(sw, /request\.mode !== 'navigate'/, "only handles page loads")
  assert.match(sw, /\/offline\.html/)
  assert.ok(existsSync(path.join(root, "public/offline.html")))
})

test("the /install page is not mistaken for a plant by the proxy", () => {
  const src = readFileSync(path.join(root, "proxy.ts"), "utf8")
  const match = src.match(/'(\/\(\(\?!.*?\)\.\+\))'/)
  assert.ok(match, "found the matcher")
  const re = new RegExp("^" + match[1].replace(/\\\\/g, "\\") + "$")
  assert.equal(re.test("/install"), false, "/install skips the plant check")
  assert.equal(re.test("/ppi"), true, "/ppi still goes through the plant check")
  assert.equal(re.test("/QRcall"), true)
  assert.equal(re.test("/installer"), true, "a plant that merely starts with install still works")
})
