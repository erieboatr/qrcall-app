import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import path from "node:path"
import test from "node:test"
import { plantManifest } from "../lib/plant-icons"
import { en, es } from "../lib/i18n/messages"

const root = path.resolve(__dirname, "..")
const board = readFileSync(path.join(root, "app/board/page.tsx"), "utf8")

test("the board still listens for live service call changes", () => {
  assert.match(board, /postgres_changes/)
  assert.match(board, /table:\s*"service_calls"/)
  assert.match(board, /filter:\s*`plant_id=eq\.\$\{plant\}`/)
})

test("the board polls as a fallback and refetches when the phone wakes up", () => {
  assert.match(board, /export const BOARD_POLL_MS = 20_000/)
  assert.match(board, /setInterval\(/)
  assert.match(board, /BOARD_POLL_MS/)
  assert.match(board, /visibilitychange/)
  assert.match(board, /addEventListener\("focus"/)
  assert.match(board, /addEventListener\("online"/)
  assert.match(board, /document\.visibilityState === "hidden"/)
})

test("the board has a way out in standalone mode and a last-updated line", () => {
  assert.match(board, /common\.backToHome/)
  assert.match(board, /plant\.admin/)
  assert.match(board, /`\/\$\{encodeURIComponent\(plant\)\}`/)
  assert.match(board, /`\/\$\{encodeURIComponent\(plant\)\}\/admin`/)
  assert.match(board, /board\.lastUpdated/)
  assert.match(board, /board\.refresh/)
  assert.equal(en["board.refresh"], "Refresh")
  assert.equal(es["board.refresh"], "Actualizar")
  assert.equal(en["board.lastUpdated"], "Last updated: {time}")
  assert.equal(es["board.lastUpdated"], "Última actualización: {time}")
})

test("a plant Home Screen app still starts on the plant home, not the board", () => {
  const m = plantManifest({ id: "ppi", name: "Produce Packaging Inc.", logo_url: null })
  assert.equal(m.start_url, "/ppi")
  assert.equal(m.scope, "/")
  assert.equal(m.display, "standalone")
  const boardShortcut = m.shortcuts?.find((s) => s.url?.startsWith("/board"))
  assert.ok(boardShortcut, "board remains a shortcut, not the start page")
})
