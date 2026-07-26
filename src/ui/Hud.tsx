/*
 * The HUD does two jobs, one at a time.
 *
 * Idle, it offers the four paths through the system — which is the main way in
 * for someone who has just arrived and does not know what to click.
 *
 * Running, it narrates one hop: the sentence, and the name of the component
 * handling it. That component is simultaneously the one the camera is on, the one
 * glowing in --comet, and the one the inspector is describing. Three surfaces,
 * one fact.
 */

import { componentById } from '../data/components'
import { TRAVERSALS, traversalById } from '../data/traversals'
import { useAtlas } from '../store/atlas'

const pad = (n: number) => String(n).padStart(2, '0')

function Picker() {
  const startTraversal = useAtlas((s) => s.startTraversal)

  return (
    <div className="hud idle">
      <span className="legend">Follow a path</span>
      <div className="paths">
        {TRAVERSALS.map((t) => (
          <button
            key={t.id}
            className={t.kind === 'incident' ? 'btn path incident' : 'btn path'}
            onClick={() => startTraversal(t.id)}
            title={t.blurb}
          >
            {t.name}
          </button>
        ))}
      </div>
      <span className="legend hud-hint">↑↓ shells · Esc closes</span>
    </div>
  )
}

export function Hud() {
  const traversalId = useAtlas((s) => s.traversalId)
  const hopIndex = useAtlas((s) => s.hopIndex)
  const playing = useAtlas((s) => s.playing)
  const stopTraversal = useAtlas((s) => s.stopTraversal)
  const stepHop = useAtlas((s) => s.stepHop)
  const setPlaying = useAtlas((s) => s.setPlaying)

  const traversal = traversalId ? traversalById(traversalId) : null
  if (!traversal) return <Picker />

  const hop = traversal.hops[hopIndex]
  const component = componentById(hop.component)
  const last = hopIndex >= traversal.hops.length - 1

  return (
    <div className={traversal.kind === 'incident' ? 'hud incident' : 'hud'}>
      <span className="counter">
        {pad(hopIndex + 1)} / {pad(traversal.hops.length)}
      </span>
      <p className="note" role="status" aria-live="polite">
        <span className="who">{component.label}</span>
        {hop.note}
      </p>
      <div className="controls">
        <button
          className="btn icon"
          onClick={() => stepHop(-1)}
          disabled={hopIndex === 0}
          aria-label="Previous hop"
        >
          Back
        </button>
        <button
          className="btn icon"
          onClick={() => {
            setPlaying(false)
            stepHop(1)
          }}
          disabled={last}
          aria-label="Next hop"
        >
          Next
        </button>
        <button className="btn icon" onClick={() => setPlaying(!playing)} disabled={last}>
          {playing ? 'Pause' : 'Play'}
        </button>
        <button className="btn icon" onClick={() => stopTraversal()}>
          Exit
        </button>
      </div>
    </div>
  )
}
