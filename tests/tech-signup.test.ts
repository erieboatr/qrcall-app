import assert from "node:assert/strict"
import test from "node:test"
import { decideSignup } from "../lib/tech-signup"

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
