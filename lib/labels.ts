import { encodeQr, qrPath, QR_QUIET_ZONE } from "./qr"
import { SITE_URL } from "./site"
import { cleanAssetCode } from "./equipment"

/**
 * Equipment QR label layouts. No database or Node-only code here, so the
 * print page, the browser and the tests all share it.
 *
 * Every QR is drawn as an SVG square with a 4-module white quiet zone. Its
 * printed size is snapped so each module is a whole number of printer dots
 * (203 dpi for Zebra labels, 300 dpi for office printers, which also suits
 * 600/1200 dpi), so the edges stay sharp and phones read it easily.
 */

export type LabelFormat = "letter" | "label-3x2" | "label-4x6" | "full-page"

export type LabelFormatSpec = {
  id: LabelFormat
  /** Button text. */
  label: string
  /** One line under the buttons. */
  hint: string
  /** CSS @page rule body. */
  page: string
  /** Largest QR size in inches, including the quiet zone. */
  maxQrInches: number
  /** Printer dots per inch used to snap the QR size. */
  dpi: number
  /** One label per printed page (label printers and the full-page sheet). */
  onePerPage: boolean
  /** Page box in inches for one-per-page formats. */
  widthIn?: number
  heightIn?: number
}

export const ZEBRA_DPI = 203
export const OFFICE_DPI = 300

export const LABEL_FORMATS: readonly LabelFormatSpec[] = [
  {
    id: "letter",
    label: "Letter sheet",
    hint: "Regular 8.5 x 11 in paper, 3 across. Cut them apart or use sticker sheets.",
    page: "size: letter; margin: 0.4in;",
    maxQrInches: 1.4,
    dpi: OFFICE_DPI,
    onePerPage: false,
  },
  {
    id: "label-3x2",
    label: "3 x 2 in labels",
    hint: "Zebra label printer, 3 in wide x 2 in tall labels. One label per machine.",
    page: "size: 3in 2in; margin: 0;",
    maxQrInches: 1.75,
    dpi: ZEBRA_DPI,
    onePerPage: true,
    widthIn: 3,
    heightIn: 2,
  },
  {
    id: "label-4x6",
    label: "4 x 6 in big labels",
    hint: "Zebra label printer, 4 in wide x 6 in tall. For evaporators and other high equipment: hang it at arm's reach.",
    page: "size: 4in 6in; margin: 0;",
    maxQrInches: 3.5,
    dpi: ZEBRA_DPI,
    onePerPage: true,
    widthIn: 4,
    heightIn: 6,
  },
  {
    id: "full-page",
    label: "Full page big QR (8.5 x 11 in)",
    hint: "One machine per page on a regular inkjet or laser printer, for waterproof printable sheets (like Cricut).",
    page: "size: letter portrait; margin: 0;",
    maxQrInches: 7.5,
    dpi: OFFICE_DPI,
    onePerPage: true,
    widthIn: 8.5,
    heightIn: 11,
  },
] as const

export const DEFAULT_LABEL_FORMAT: LabelFormat = "letter"

export function labelFormat(value: string | string[] | null | undefined): LabelFormatSpec {
  const id = Array.isArray(value) ? value[0] : value
  return LABEL_FORMATS.find((f) => f.id === id) ?? LABEL_FORMATS[0]
}

export const ZEBRA_HINT =
  "For Zebra printers: pick your Zebra in the print dialog, set paper size to match the label, scale 100% (Actual size), margins None."
export const FULL_PAGE_HINT =
  "For the full page: pick your regular printer, paper size Letter, scale 100% (Actual size), margins None. Use the printer setting for your waterproof sheet (often \"Glossy\" or \"Photo paper\")."

/**
 * The web address a machine's QR opens: the call form, filled in for that machine.
 * The asset code goes in as `id`, the same as PPI's first stickers
 * (`?plant=ppi&equip=CVP+Bag+sealer&id=323&loc=FC+Processing`).
 */
export function equipmentCallUrl(plantId: string, name: string, location?: string | null, assetCode?: string | null): string {
  const params = new URLSearchParams({ plant: plantId, equip: name.trim() })
  const code = cleanAssetCode(assetCode)
  if (code) params.set("id", code)
  const loc = (location || "").trim()
  if (loc) params.set("loc", loc)
  return `${SITE_URL}/call?${params.toString()}`
}

/**
 * Biggest printed QR size (inches) not over `maxInches` where every module is
 * a whole number of printer dots. Returns the size and dots per module.
 */
export function snapQrInches(totalModules: number, maxInches: number, dpi: number): { inches: number; dotsPerModule: number } {
  const dotsPerModule = Math.max(1, Math.floor((maxInches * dpi) / totalModules))
  return { inches: (dotsPerModule * totalModules) / dpi, dotsPerModule }
}

export type LabelQr = {
  /** Modules across, including the 4-module quiet zone on each side. */
  total: number
  /** SVG path of the dark modules in a `0 0 total total` viewBox. */
  path: string
}

export function labelQr(url: string): LabelQr {
  const modules = encodeQr(url, "M")
  return { total: modules.length + 2 * QR_QUIET_ZONE, path: qrPath(modules) }
}

export type LabelItem = {
  id: string
  name: string
  location: string | null
  /** Printed as "#<code>" under the location. */
  assetCode: string | null
  url: string
  qr: LabelQr
}

export function buildLabelItems(
  plantId: string,
  rows: { id: string; name: string | null; location: string | null; asset_code?: string | null }[]
): LabelItem[] {
  return rows
    .filter((row) => (row.name || "").trim())
    .map((row) => {
      const name = (row.name as string).trim()
      const location = row.location?.trim() || null
      const assetCode = cleanAssetCode(row.asset_code)
      const url = equipmentCallUrl(plantId, name, location, assetCode)
      return { id: row.id, name, location, assetCode, url, qr: labelQr(url) }
    })
}

/** Shrink long equipment names so they still fit their label. */
export function nameFontPt(name: string, basePt: number, comfortableChars: number): number {
  const len = name.trim().length
  if (len <= comfortableChars) return basePt
  return Math.max(Math.round(basePt * 0.55), Math.round((basePt * comfortableChars) / len))
}

/** Layout CSS for the labels (plain CSS, so prints look the same everywhere). */
export const LABEL_CSS = `
.qr-svg { display: block; shape-rendering: crispEdges; background: #fff; }
.qr-labels { color: #000; background: #fff; font-family: Arial, Helvetica, sans-serif; }
.qr-labels .qr-name { font-weight: 700; line-height: 1.1; overflow-wrap: anywhere; }
.qr-labels .qr-scan { font-weight: 700; }

.qr-fmt-letter { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.15in; }
.qr-fmt-letter .qr-label { border: 1.5px solid #000; border-radius: 0.08in; padding: 0.12in; text-align: center; break-inside: avoid; page-break-inside: avoid; display: flex; flex-direction: column; align-items: center; }
.qr-fmt-letter .qr-name { font-size: 13pt; }
.qr-fmt-letter .qr-loc { font-size: 10pt; margin: 0.03in 0 0.04in; }
.qr-fmt-letter .qr-asset { font-size: 10pt; margin: 0 0 0.04in; }
.qr-fmt-letter .qr-scan { font-size: 10pt; margin-top: 0.04in; }

.qr-page { box-sizing: border-box; overflow: hidden; break-after: page; page-break-after: always; break-inside: avoid; background: #fff; }
.qr-page:last-child { break-after: auto; page-break-after: auto; }

.qr-fmt-label-3x2 .qr-page { width: 3in; height: 2in; padding: 0.1in 0.1in 0.1in 0.06in; display: flex; align-items: center; gap: 0.06in; }
.qr-fmt-label-3x2 .qr-text { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 0.05in; }
.qr-fmt-label-3x2 .qr-loc { font-size: 9pt; overflow-wrap: anywhere; }
.qr-fmt-label-3x2 .qr-asset { font-size: 9pt; font-weight: 700; }
.qr-fmt-label-3x2 .qr-scan { font-size: 9pt; line-height: 1.1; }
.qr-fmt-label-3x2 .qr-site { font-size: 7pt; }

.qr-fmt-label-4x6 .qr-page { width: 4in; height: 6in; padding: 0.25in; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 0.08in; }
.qr-fmt-label-4x6 .qr-loc { font-size: 18pt; overflow-wrap: anywhere; }
.qr-fmt-label-4x6 .qr-asset { font-size: 16pt; font-weight: 700; }
.qr-fmt-label-4x6 .qr-scan { font-size: 18pt; }
.qr-fmt-label-4x6 .qr-site { font-size: 10pt; }

.qr-fmt-full-page .qr-page { width: 8.5in; height: 11in; padding: 0.4in; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 0.1in; }
.qr-fmt-full-page .qr-loc { font-size: 24pt; overflow-wrap: anywhere; }
.qr-fmt-full-page .qr-asset { font-size: 22pt; font-weight: 700; }
.qr-fmt-full-page .qr-scan { font-size: 28pt; }
.qr-fmt-full-page .qr-site { font-size: 12pt; }
`
