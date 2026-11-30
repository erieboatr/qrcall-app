import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import {
  DEFAULT_LANG,
  formatDateTime,
  langFromTag,
  pickLang,
  translate,
  translateServerError,
  valueLabel,
} from "../lib/i18n"
import { en, es, type MessageKey } from "../lib/i18n/messages"
import { SERVER_ERRORS_ES } from "../lib/i18n/server-errors"

const read = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8")
const keys = Object.keys(en) as MessageKey[]

// Words that are the same in both languages on purpose.
const SAME_IN_BOTH: MessageKey[] = ["tech.pin", "plant.admin", "install.iphone", "install.android"]

test("Spanish has exactly the same keys as English", () => {
  const esKeys = Object.keys(es)
  assert.deepEqual(
    keys.filter((key) => !(key in es)),
    [],
    "keys missing in es (add them to lib/i18n/messages.ts)"
  )
  assert.deepEqual(
    esKeys.filter((key) => !(key in en)),
    [],
    "keys in es that English does not have"
  )
})

test("no message is empty, and Spanish is really translated", () => {
  for (const key of keys) {
    assert.ok(en[key].trim(), `${key} is empty in en`)
    assert.ok(es[key].trim(), `${key} is empty in es`)
    if (!SAME_IN_BOTH.includes(key)) assert.notEqual(es[key], en[key], `${key} is still English in es`)
  }
})

test("placeholders match between languages and **bold** marks are closed", () => {
  const holes = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join(",")
  for (const key of keys) {
    assert.equal(holes(es[key]), holes(en[key]), `${key}: {placeholders} differ`)
    assert.equal((es[key].split("**").length - 1) % 2, 0, `${key}: unclosed ** in es`)
    assert.equal((en[key].split("**").length - 1) % 2, 0, `${key}: unclosed ** in en`)
  }
})

test("every English API error our server can send has a Spanish line", () => {
  const files = ["lib/tech-auth.ts", "lib/tech-handlers.ts", "lib/tech-deps.ts"]
  const found = new Set<string>()
  for (const file of files) {
    const source = read(file)
    for (const match of source.matchAll(/(?:error:|new SetupError\(|const (?:INVALID_LOGIN|SETUP_MESSAGE) =)\s*"((?:[^"\\]|\\.)+)"/g)) {
      found.add(match[1])
    }
  }
  assert.ok(found.size >= 20, `expected to find the API messages, found ${found.size}`)
  for (const message of found) {
    // Internal errors that are logged, not shown to a person, are not messages.
    if (/^(TECH_SESSION_SECRET is not set|Invalid (technician|plant) id)$/.test(message)) continue
    assert.ok(SERVER_ERRORS_ES[message], `add a Spanish line in lib/i18n/server-errors.ts for: "${message}"`)
  }
  for (const message of Object.keys(SERVER_ERRORS_ES)) {
    assert.ok(found.has(message), `server-errors.ts has a line the server never sends (typo or old message?): "${message}"`)
  }
})

test("language choice order: ?lang=, saved choice, phone language, English", () => {
  assert.equal(pickLang({}), DEFAULT_LANG)
  assert.equal(DEFAULT_LANG, "en")
  assert.equal(pickLang({ browserLanguages: ["es-MX", "en-US"] }), "es")
  assert.equal(pickLang({ browserLanguages: ["fr-FR", "es"] }), "es")
  assert.equal(pickLang({ browserLanguages: ["fr-FR"] }), "en")
  assert.equal(pickLang({ saved: "en", browserLanguages: ["es-MX"] }), "en")
  assert.equal(pickLang({ saved: "es", browserLanguages: ["en-US"] }), "es")
  assert.equal(pickLang({ saved: "nonsense", browserLanguages: ["es"] }), "es")
  assert.equal(pickLang({ urlParam: "es", saved: "en" }), "es")
  assert.equal(pickLang({ urlParam: "xx", saved: "es" }), "es")
  assert.equal(langFromTag("ES_us"), "es")
  assert.equal(langFromTag(""), undefined)
})

test("translate fills placeholders and never returns blank", () => {
  assert.equal(translate("en", "board.plant", { plant: "PPI" }), "Plant: PPI")
  assert.equal(translate("es", "board.plant", { plant: "PPI" }), "Planta: PPI")
  assert.equal(translate("es", "board.plant"), "Planta: {plant}")
  const missing = "no.such.key" as MessageKey
  assert.equal(translate("es", missing), "no.such.key")
})

test("English text is unchanged for the strings the screens always had", () => {
  assert.equal(en["call.title"], "Service Call")
  assert.equal(en["call.submit"], "Submit Call")
  assert.equal(en["tech.operator"], "Call submitted. A technician has been notified.")
  assert.equal(en["tech.arrived"], "Arrived")
  assert.equal(en["board.title"], "Live Status Board")
  assert.equal(en["signup.consent5"], "Reply STOP to opt out. Reply HELP for help.")
})

test("priority and status show in Spanish but unknown values show as stored", () => {
  assert.equal(valueLabel("es", "priority", "Critical"), "Crítica")
  assert.equal(valueLabel("en", "priority", "Critical"), "Critical")
  assert.equal(valueLabel("es", "status", "Needs More Work"), "Necesita más trabajo")
  assert.equal(valueLabel("es", "status", "Some New Status"), "Some New Status")
  assert.equal(valueLabel("es", "status", null), "")
})

test("API errors: Spanish when known, original text otherwise", () => {
  const known = "That mobile number or PIN is not valid."
  assert.equal(translateServerError("en", known, "tech.signInFailed"), known)
  assert.equal(translateServerError("es", known, "tech.signInFailed"), "Ese número de celular o PIN no es válido.")
  assert.equal(translateServerError("es", "Brand new message", "tech.signInFailed"), "Brand new message")
  assert.equal(translateServerError("es", undefined, "tech.signInFailed"), "No se pudo iniciar sesión.")
})

test("date formatting accepts both languages", () => {
  const iso = "2026-11-28T20:00:00Z"
  assert.ok(formatDateTime("en", iso).length > 0)
  assert.ok(formatDateTime("es", iso).length > 0)
})

test("phone screens have no hard-coded English labels, alerts or alt text left", () => {
  const screens = [
    "app/call/page.tsx",
    "app/board/page.tsx",
    "app/completed/page.tsx",
    "app/tech-signup/sms/signup-form.tsx",
    "components/tech-on-call.tsx",
    "components/plant-home.tsx",
    "components/demo-home.tsx",
    "components/install-guide.tsx",
    "components/install-app-button.tsx",
    "components/not-found-content.tsx",
  ]
  for (const file of screens) {
    const source = read(file)
    assert.doesNotMatch(source, /alert\(\s*["'`]/, `${file}: alert() with a literal string`)
    assert.doesNotMatch(source, /\b(alt|aria-label|placeholder|title)="[A-Za-z]/, `${file}: literal alt/aria-label/placeholder/title`)
    assert.doesNotMatch(source, />\s*[A-Z][a-z]+(?: [A-Za-z']+)+\s*</, `${file}: English words written straight into the markup`)
    assert.match(source, /useLang\(\)/, `${file}: should use useLang()`)
  }
})
