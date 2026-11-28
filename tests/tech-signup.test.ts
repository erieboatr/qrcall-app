import assert from "node:assert/strict"
import test from "node:test"
import { OTHER_PLANT_MESSAGE, decideSignup, isOtherPlantError } from "../lib/tech-signup"

test("new phone is inserted", () => {
  assert.deepEqual(decideSignup(null, "QRcall"), { action: "insert" })
})

test("phone already at this plant is updated", () => {
  assert.deepEqual(decideSignup({ id: "t1", plant_id: "ppi" }, "ppi"), {
    action: "update",
    id: "t1",
  })
})

test("phone with no plant is attached to this plant", () => {
  assert.deepEqual(decideSignup({ id: "t2", plant_id: null }, "QRcall"), {
    action: "adopt",
    id: "t2",
  })
})

test("phone at another plant is never changed", () => {
  assert.deepEqual(decideSignup({ id: "t3", plant_id: "ppi" }, "QRcall"), {
    action: "other-plant",
  })
  assert.deepEqual(decideSignup({ id: "t3", plant_id: "QRcall" }, "ppi"), {
    action: "other-plant",
  })
})

test("several rows: the row at this plant is updated", () => {
  const rows = [
    { id: "a", plant_id: "ppi" },
    { id: "b", plant_id: "QRcall" },
  ]
  assert.deepEqual(decideSignup(rows, "QRcall"), { action: "update", id: "b" })
  assert.deepEqual(decideSignup(rows, "ppi"), { action: "update", id: "a" })
})

test("approved number at another plant gets its own row here", () => {
  assert.deepEqual(
    decideSignup([{ id: "a", plant_id: "ppi" }], "QRcall", { multiPlantAllowed: true }),
    { action: "insert" }
  )
})

test("not approved: still blocked, exactly as before", () => {
  assert.deepEqual(
    decideSignup([{ id: "a", plant_id: "ppi" }], "QRcall", { multiPlantAllowed: false }),
    { action: "other-plant" }
  )
  assert.deepEqual(decideSignup([], "ppi"), { action: "insert" })
})

test("database refusals map to the one-plant message", () => {
  assert.equal(isOtherPlantError({ code: "23505", message: "phone_at_other_plant" }), true)
  assert.equal(
    isOtherPlantError({ code: "23505", message: 'duplicate key value violates unique constraint "technicians_phone_key"' }),
    true
  )
  assert.equal(isOtherPlantError({ code: "23505", message: "technicians_plant_phone_key" }), false)
  assert.equal(isOtherPlantError(null), false)
})

test("the one-plant message is unchanged", () => {
  assert.equal(
    OTHER_PLANT_MESSAGE,
    "This mobile number is already signed up at a different plant. A number can be at only one plant. Use a different mobile number, or ask your plant admin to move you."
  )
})
