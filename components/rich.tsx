import { Fragment, type ReactNode } from 'react'

/** Turns `**bold**` in a translated string into <strong>. Nothing else is interpreted. */
export function Rich({ text }: { text: string }): ReactNode {
  return text.split('**').map((part, index) =>
    index % 2 === 1 ? <strong key={index}>{part}</strong> : <Fragment key={index}>{part}</Fragment>
  )
}
