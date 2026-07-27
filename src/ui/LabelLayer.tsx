/*
 * The interaction surface.
 *
 * One <button> per body, positioned over it every frame by scene/Projector. It
 * has three states, and that progression is the whole navigation model:
 *
 *   dot         a small transparent hit target. Every body always has one, so
 *               everything is reachable by pointer and by Tab even when its
 *               shell is not the active one.
 *   named       the shell you are on, plus the stars, plus whatever is focused.
 *   summarised  on hover or focus, the name grows a one-line explanation.
 *
 * Keeping the hit target permanent is what makes "name on hover" possible at
 * all — an invisible label with pointer-events: none can never be hovered, so
 * the dot stays live even while the text is hidden.
 */

import { useCallback } from 'react'
import { COMPONENTS, designatorOf } from '../data/components'
import { conceptById } from '../data/concepts'
import { shellById } from '../data/system'
import { traversalById } from '../data/traversals'
import { focusedComponentId, useAtlas } from '../store/atlas'
import { registerAnchor } from '../scene/projection'

/**
 * Who wins an overlap. Whatever the reader is looking at, plus the landmarks
 * they navigate by: a live hop or a selection always beats a star, and a star
 * always beats an ordinary process.
 */
const priorityOf = (id: string, kind: string, state: string) => {
  if (state === 'live') return 100
  if (state === 'focus') return 90
  if (state === 'hover') return 80
  if (kind === 'star') return 70
  if (kind === 'planet') return 60
  if (kind === 'ring') return 50
  if (kind === 'forbidden') return 45
  if (kind === 'ringlet') return 40
  return 30 + (id.length % 5) // stable tiebreak, so labels do not flicker
}

export function LabelLayer() {
  const phase = useAtlas((s) => s.phase)
  const activeShell = useAtlas((s) => s.activeShell)
  const hovered = useAtlas((s) => s.hovered)
  const traversalId = useAtlas((s) => s.traversalId)
  const hopIndex = useAtlas((s) => s.hopIndex)
  const focused = useAtlas(focusedComponentId)
  const select = useAtlas((s) => s.select)
  const hover = useAtlas((s) => s.hover)

  const traversal = traversalId ? traversalById(traversalId) : null
  const liveId = traversal ? traversal.hops[hopIndex].component : null

  const ref = useCallback(
    (id: string, priority: number) => (el: HTMLButtonElement | null) =>
      registerAnchor(id, el, priority),
    [],
  )

  // The hero is a portrait of the system, not a diagram of it. Labels arrive
  // once you decide to look closer.
  if (phase === 'hero') return null

  return (
    <div className="labels">
      {COMPONENTS.map((c) => {
        const state =
          c.id === liveId
            ? 'live'
            : c.id === focused
              ? 'focus'
              : c.id === hovered
                ? 'hover'
                : 'idle'

        // Named by default on the shell being read, and for the two stars, which
        // are the landmarks everything else is described relative to.
        const named = c.shell === activeShell || c.kind === 'star' || state !== 'idle'
        const summarised = state === 'hover' || state === 'focus' || state === 'live'
        const concept = c.conceptId ? conceptById(c.conceptId) : undefined

        return (
          <button
            key={c.id}
            ref={ref(c.id, priorityOf(c.id, c.kind, state))}
            className="label"
            data-state={state}
            data-kind={c.kind}
            data-status={c.status ?? 'running'}
            data-temp={shellById(c.shell).temp}
            data-named={named}
            onClick={() => select(c.id)}
            onPointerEnter={() => hover(c.id)}
            onPointerLeave={() => hover(null)}
            onFocus={() => hover(c.id)}
            onBlur={() => hover(null)}
          >
            <span className="label-name">
              {c.label}
              {c.status === 'stopped' && <span className="tag-stopped">stopped</span>}
            </span>
            {summarised && <span className="label-more">{concept?.oneLine ?? c.provides}</span>}
            <span className="visually-hidden">
              {' '}
              — {designatorOf(c)}. {c.provides}
            </span>
          </button>
        )
      })}
    </div>
  )
}
