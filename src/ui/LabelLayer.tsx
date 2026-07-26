/*
 * The interaction surface.
 *
 * One <button> per visible body, positioned over it by scene/Projector. Only the
 * active shell is labelled — plus whatever is focused, so a comet hop into
 * another shell still has a name while the camera is on its way there.
 *
 * Labelling one shell at a time keeps the tab order honest and the sky readable:
 * every body stays visible, but only one shell's worth of text is ever on screen.
 */

import { useCallback } from 'react'
import { COMPONENTS, designatorOf } from '../data/components'
import { shellById } from '../data/system'
import { traversalById } from '../data/traversals'
import { focusedComponentId, useAtlas } from '../store/atlas'
import { registerAnchor } from '../scene/projection'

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

  /**
   * Who wins an overlap. The rule is "whatever the reader is looking at, plus the
   * landmarks they navigate by" — a live hop or a selection always beats a star,
   * and a star always beats an ordinary process.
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

  const ref = useCallback(
    (id: string, priority: number) => (el: HTMLButtonElement | null) =>
      registerAnchor(id, el, priority),
    [],
  )

  // The hero is a portrait of the system, not a diagram of it. Labels arrive
  // once you decide to look closer.
  if (phase === 'hero') return null

  const visible = COMPONENTS.filter(
    (c) =>
      c.shell === activeShell ||
      c.id === focused ||
      c.id === liveId ||
      // Stars are always named. They are the landmarks you navigate by.
      c.kind === 'star',
  )

  return (
    <div className="labels">
      {visible.map((c) => {
        const state =
          c.id === liveId
            ? 'live'
            : c.id === focused
              ? 'focus'
              : c.id === hovered
                ? 'hover'
                : 'idle'
        return (
          <button
            key={c.id}
            ref={ref(c.id, priorityOf(c.id, c.kind, state))}
            className="label"
            data-state={state}
            data-kind={c.kind}
            data-status={c.status ?? 'running'}
            data-temp={shellById(c.shell).temp}
            onClick={() => select(c.id)}
            onPointerEnter={() => hover(c.id)}
            onPointerLeave={() => hover(null)}
            onFocus={() => hover(c.id)}
            onBlur={() => hover(null)}
          >
            {c.label}
            {c.status === 'stopped' && <span className="tag-stopped">stopped</span>}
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
