import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { cleanAssetCode, cleanEquipmentInput, missingAssetCodeColumn } from "../lib/equipment"

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")

test("asset codes are trimmed, blank means none, and 323.0 from old stickers becomes 323", () => {
  assert.equal(cleanAssetCode(" 323.0 "), "323")
  assert.equal(cleanAssetCode("902.00"), "902")
  assert.equal(cleanAssetCode("12.5"), "12.5")
  assert.equal(cleanAssetCode("PPI-0042"), "PPI-0042")
  assert.equal(cleanAssetCode("A  12"), "A 12")
  assert.equal(cleanAssetCode(""), null)
  assert.equal(cleanAssetCode("   "), null)
  assert.equal(cleanAssetCode(null), null)
  assert.equal(cleanAssetCode(323), null, "only text from a form or link")
  assert.equal(cleanAssetCode("x".repeat(100))?.length, 60)
})

test("equipment form input is cleaned and checked", () => {
  assert.deepEqual(cleanEquipmentInput({ name: " Galaxy #2 ", location: "Maintenance ", assetCode: "" }), {
    ok: true,
    value: { name: "Galaxy #2", location: "Maintenance", asset_code: null },
  })
  assert.deepEqual(cleanEquipmentInput({ name: "A&B Pack Conveyor ", location: "" }), {
    ok: true,
    value: { name: "A&B Pack Conveyor", location: null, asset_code: null },
  })
  assert.equal(cleanEquipmentInput({ name: "", location: "Repack" }).ok, false)
  assert.equal(cleanEquipmentInput({ name: "Filler", assetCode: "x".repeat(61) }).ok, false)
})

test("the missing-column check only matches the asset_code column error", () => {
  assert.equal(missingAssetCodeColumn({ code: "PGRST204", message: "Could not find the 'asset_code' column of 'service_calls' in the schema cache" }), true)
  assert.equal(missingAssetCodeColumn({ code: "42703", message: 'column equipment.asset_code does not exist' }), true)
  assert.equal(missingAssetCodeColumn({ code: "42501", message: "new row violates row-level security policy" }), false)
  assert.equal(missingAssetCodeColumn({ code: "PGRST204", message: "Could not find the 'other' column" }), false)
  assert.equal(missingAssetCodeColumn(null), false)
})

test("the call form keeps working for old PPI stickers (equip, id, loc, line) and never drops a call over asset_code", () => {
  const page = read("app/call/page.tsx")
  assert.match(page, /cleanAssetCode\(searchParams\.get\('id'\)\)/)
  assert.match(page, /searchParams\.get\('equip'\)/)
  assert.match(page, /searchParams\.get\('loc'\)/)
  assert.match(page, /assetCode \? \{ \.\.\.call, asset_code: assetCode \} : call/, "no asset_code sent when the link has no id")
  assert.match(page, /missingAssetCodeColumn\(error\)\) \{\s*;\(\{ error \} = await supabase\.from\('service_calls'\)\.insert\(call\)\)/, "retries without the column")
  assert.ok(!page.includes("equipment_id"), "the browser does not pick an equipment row")
})
