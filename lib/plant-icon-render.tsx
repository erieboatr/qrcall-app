import { ImageResponse } from 'next/og'
import { fitInside, imageInfo, PLANT_ICON_FILES, type PlantIconFile } from '@/lib/plant-icons'

/** Draws the logo, centered and padded, on a white square. Returns null if the bytes are not a PNG/JPEG. */
export function renderPlantIcon(logo: Uint8Array, file: PlantIconFile): ImageResponse | null {
  const info = imageInfo(logo)
  if (!info) return null
  const { size, fraction } = PLANT_ICON_FILES[file]
  const fit = fitInside(info.width, info.height, Math.round(size * fraction))
  const dataUrl = `data:image/${info.type};base64,${Buffer.from(logo).toString('base64')}`
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#ffffff',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={dataUrl} width={fit.width} height={fit.height} alt="" />
      </div>
    ),
    { width: size, height: size },
  )
}
