/*
 * A two-mark inline renderer: **bold** and `code`.
 *
 * Not a markdown library, on purpose. The concept text needs to emphasise one
 * clause and set the odd identifier in mono, and pulling in a parser to do that
 * would be more code than the thing it renders.
 */

import { Fragment, useMemo } from 'react'

const TOKEN = /(\*\*[^*]+\*\*|`[^`]+`)/g

export function Inline({ text }: { text: string }) {
  const parts = useMemo(() => text.split(TOKEN).filter(Boolean), [text])

  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i}>{part.slice(2, -2)}</strong>
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return <code key={i}>{part.slice(1, -1)}</code>
        }
        return <Fragment key={i}>{part}</Fragment>
      })}
    </>
  )
}
