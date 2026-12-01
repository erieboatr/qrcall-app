import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { DEMO_MACHINES, DEMO_QR_SRC } from "../lib/demo"

// These checks catch a damaged QR image (for example one missing path piece),
// which phones cannot scan even though it still looks like a QR code.

const QUIET_ZONE = 4

function readSvg(src: string): string {
  return readFileSync(new URL(`../public${src}`, import.meta.url), "utf8")
}

/** Turn segno's row-by-row path into a grid of dark modules. */
function modules(svg: string): { size: number; dark: boolean[][] } {
  const viewBox = svg.match(/viewBox="0 0 (\d+) (\d+)"/)
  assert.ok(viewBox, "SVG needs a viewBox so it scales cleanly")
  const scale = Number(svg.match(/scale\((\d+)\)/)?.[1])
  assert.ok(scale > 0, "SVG needs a module scale")
  const size = Number(viewBox[1]) / scale
  assert.ok(Number.isInteger(size), "viewBox must be a whole number of modules")
  const d = svg.match(/class="qrline"[^>]*\sd="([^"]+)"/)?.[1]
  assert.ok(d, "SVG needs the QR path")
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false))
  let x = 0
  let y = 0
  for (const [, cmd, args] of d.matchAll(/([MmHh])([-\d. ]+)/g)) {
    const nums = args.trim().split(/\s+/).map(Number)
    if (cmd === "M") [x, y] = nums
    else if (cmd === "m") {
      x += nums[0]
      y += nums[1]
    } else {
      const len = cmd === "h" ? nums[0] : nums[0] - x
      const row = Math.floor(y)
      for (let i = 0; i < len; i++) {
        const col = x + i
        assert.ok(col >= 0 && col < size && row >= 0 && row < size, `module ${col},${row} is outside the image`)
        dark[row][col] = true
      }
      x += len
    }
  }
  return { size, dark }
}

function assertFinder(dark: boolean[][], left: number, top: number, label: string) {
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 7; c++) {
      const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3))
      assert.equal(dark[top + r][left + c], ring !== 2, `${label} finder square is damaged at ${c},${r}`)
    }
  }
}

for (const machine of DEMO_MACHINES) {
  test(`demo QR for ${machine.name} is a clean, scannable black-on-white code`, () => {
    const svg = readSvg(DEMO_QR_SRC[machine.slug])
    assert.match(svg, /fill="#fff"/, "needs a solid white background")
    assert.match(svg, /stroke="#000"/, "needs black modules")
    const { size, dark } = modules(svg)
    const q = QUIET_ZONE
    const code = size - 2 * q
    assert.ok(code >= 21 && (code - 17) % 4 === 0, `unexpected QR size ${code}`)

    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const inBorder = r < q || c < q || r >= size - q || c >= size - q
        if (inBorder) assert.equal(dark[r][c], false, `quiet zone must be empty at ${c},${r}`)
      }
    }

    assertFinder(dark, q, q, "top-left")
    assertFinder(dark, q + code - 7, q, "top-right")
    assertFinder(dark, q, q + code - 7, "bottom-left")

    for (let i = 8; i < code - 8; i++) {
      assert.equal(dark[q + 6][q + i], i % 2 === 0, `top timing line is damaged at ${i}`)
      assert.equal(dark[q + i][q + 6], i % 2 === 0, `left timing line is damaged at ${i}`)
    }
  })
}

test("the QR maker script uses the live site and the demo machine names", () => {
  const script = readFileSync(new URL("../scripts/make-demo-qr.py", import.meta.url), "utf8")
  assert.match(script, /SITE_URL = "https:\/\/www\.qrcall\.app"/)
  for (const machine of DEMO_MACHINES) {
    assert.ok(script.includes(`("${machine.slug}", "${machine.name}", "${machine.location}")`), `${machine.slug} missing`)
  }
})
