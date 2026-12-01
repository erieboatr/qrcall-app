import { LABEL_CSS, nameFontPt, snapQrInches, type LabelFormatSpec, type LabelItem } from '@/lib/labels'

/** One QR as a crisp SVG square (quiet zone included), sized in printed inches. */
function QrSvg({ item, spec }: { item: LabelItem; spec: LabelFormatSpec }) {
  const { inches } = snapQrInches(item.qr.total, spec.maxQrInches, spec.dpi)
  const size = `${inches.toFixed(4)}in`
  return (
    <svg
      className="qr-svg"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${item.qr.total} ${item.qr.total}`}
      width={size}
      height={size}
      style={{ width: size, height: size, flex: 'none' }}
      shapeRendering="crispEdges"
      role="img"
      aria-label={`QR code for ${item.name}`}
    >
      <rect width={item.qr.total} height={item.qr.total} fill="#fff" />
      <path d={item.qr.path} fill="#000" />
    </svg>
  )
}

function Loc({ item }: { item: LabelItem }) {
  return (
    <>
      {item.location ? <div className="qr-loc">Loc: {item.location}</div> : null}
      {item.assetCode ? <div className="qr-asset">#{item.assetCode}</div> : null}
    </>
  )
}

/**
 * The printable labels for one format. No hooks, so it renders the same on the
 * server, in the browser and in the preview script.
 */
export function QrLabelPages({ items, spec }: { items: LabelItem[]; spec: LabelFormatSpec }) {
  return (
    <div className={`qr-labels qr-fmt-${spec.id}`}>
      <style>{LABEL_CSS}</style>
      {items.map((item) => {
        switch (spec.id) {
          case 'label-3x2':
            return (
              <section key={item.id} className="qr-page qr-label">
                <QrSvg item={item} spec={spec} />
                <div className="qr-text">
                  <div className="qr-name" style={{ fontSize: `${nameFontPt(item.name, 13, 20)}pt` }}>{item.name}</div>
                  <Loc item={item} />
                  <div className="qr-scan">Scan for Service Call</div>
                  <div className="qr-site">qrcall.app</div>
                </div>
              </section>
            )
          case 'label-4x6':
            return (
              <section key={item.id} className="qr-page qr-label">
                <div className="qr-name" style={{ fontSize: `${nameFontPt(item.name, 30, 16)}pt` }}>{item.name}</div>
                <Loc item={item} />
                <QrSvg item={item} spec={spec} />
                <div className="qr-scan">Scan for Service Call</div>
                <div className="qr-site">qrcall.app</div>
              </section>
            )
          case 'full-page':
            return (
              <section key={item.id} className="qr-page qr-label">
                <div className="qr-name" style={{ fontSize: `${nameFontPt(item.name, 40, 24)}pt` }}>{item.name}</div>
                <Loc item={item} />
                <QrSvg item={item} spec={spec} />
                <div className="qr-scan">Scan for Service Call</div>
                <div className="qr-site">qrcall.app</div>
              </section>
            )
          default:
            return (
              <section key={item.id} className="qr-label">
                <div className="qr-name" style={{ fontSize: `${nameFontPt(item.name, 13, 22)}pt` }}>{item.name}</div>
                <Loc item={item} />
                <QrSvg item={item} spec={spec} />
                <div className="qr-scan">Scan for Service Call</div>
              </section>
            )
        }
      })}
    </div>
  )
}
