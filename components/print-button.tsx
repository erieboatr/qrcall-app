'use client'

export function PrintButton({ label, hrefLabel, href }: { label: string; hrefLabel: string; href: string }) {
  return (
    <p className="no-print mb-4 text-sm">
      <a href={href} className="text-red-700 underline">{hrefLabel}</a>
      {' · '}
      <button type="button" className="text-red-700 underline" onClick={() => window.print()}>
        {label}
      </button>
    </p>
  )
}
