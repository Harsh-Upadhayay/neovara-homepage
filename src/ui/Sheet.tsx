/*
 * The detail sheet.
 *
 * It rises from the bottom rather than sitting down one side, for a reason
 * specific to this drawing: the system is a disc whose horizontal centre carries
 * meaning — left sky is one host, right sky the other. A side panel forces the
 * disc off-centre to stay visible, which quietly breaks that reading. A sheet
 * only costs height, so the symmetry survives and the camera compensates by
 * shifting its lens up.
 *
 * It reports its own height into `viewState` every time it changes, because the
 * camera has to know how much of the viewport it can still use.
 */

import { useEffect, useLayoutEffect, useRef } from 'react'
import { viewState } from '../scene/viewState'
import { useAtlas } from '../store/atlas'
import { Detail } from './Detail'

export function Sheet() {
  const selected = useAtlas((s) => s.selected)
  const incident = useAtlas((s) => s.incident)
  const concept = useAtlas((s) => s.concept)
  const traversalId = useAtlas((s) => s.traversalId)
  const select = useAtlas((s) => s.select)

  // Open whenever there is something worth reading: a selection, an incident, or
  // a running traversal whose narration needs somewhere to land.
  const open = Boolean(selected || incident || (traversalId && concept))
  const el = useRef<HTMLElement>(null)

  useLayoutEffect(() => {
    const report = () => {
      const height = open && el.current ? el.current.getBoundingClientRect().height : 0
      viewState.sheet = Math.min(0.62, height / window.innerHeight)
    }
    report()
    window.addEventListener('resize', report)
    return () => {
      window.removeEventListener('resize', report)
      if (!open) viewState.sheet = 0
    }
  }, [open, selected, incident, concept])

  // Reading position resets with the content. During a traversal it changes
  // under you every few seconds, and landing halfway down is disorienting.
  const body = useRef<HTMLDivElement>(null)
  useEffect(() => {
    body.current?.scrollTo({ top: 0 })
  }, [selected, concept, incident])

  if (!open) return null

  return (
    <aside className="sheet" ref={el} aria-label="Detail">
      <div className="sheet-grip">
        <button
          className="btn icon sheet-close"
          onClick={() => select(null)}
          aria-label="Close the detail sheet"
        >
          Close ▾
        </button>
      </div>
      <div className="sheet-body" ref={body}>
        <Detail />
      </div>
    </aside>
  )
}
