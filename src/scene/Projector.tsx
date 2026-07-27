/*
 * Moves the DOM labels over their bodies, once per frame, and decides which ones
 * survive an overlap.
 *
 * Two things matter for performance here. All layout READS happen in the first
 * pass and all style WRITES in the second, so the browser is never forced to
 * re-layout mid-loop. And the overlap test is O(n²) over the visible labels only
 * — a dozen or so — which is far cheaper than the alternative of letting labels
 * pile on top of each other and making the reader do the work.
 */

import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { componentById } from '../data/components'
import { eachAnchor } from './projection'
import { labelPosition } from './Bodies'
import { viewState } from './viewState'

const v = new THREE.Vector3()

interface Placed {
  left: number
  top: number
  right: number
  bottom: number
}

/** A little breathing room, so labels are separated rather than merely not touching. */
const GUTTER = 4

const overlaps = (a: Placed, b: Placed) =>
  a.left < b.right + GUTTER &&
  a.right + GUTTER > b.left &&
  a.top < b.bottom + GUTTER &&
  a.bottom + GUTTER > b.top

interface Candidate {
  el: HTMLElement
  priority: number
  sx: number
  sy: number
  w: number
  h: number
  behind: boolean
  named: boolean
}

export function Projector() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  useFrame(() => {
    const fade = viewState.labels
    const candidates: Candidate[] = []

    // --- pass 1: read only ---------------------------------------------
    eachAnchor((id, anchor) => {
      const p = labelPosition(componentById(id))
      v.set(p.x, p.y, p.z)
      v.project(camera)

      candidates.push({
        el: anchor.el,
        priority: anchor.priority,
        sx: (v.x * 0.5 + 0.5) * size.width,
        sy: (-v.y * 0.5 + 0.5) * size.height,
        w: anchor.el.offsetWidth,
        h: anchor.el.offsetHeight,
        behind: v.z > 1,
        // Collapsed labels are a small transparent dot. They must never be
        // culled, or the body they belong to becomes unreachable.
        named: anchor.el.dataset.named === 'true',
      })
    })

    // Highest priority claims its space first; everything else yields to it.
    candidates.sort((a, b) => b.priority - a.priority)

    // --- pass 2: write only --------------------------------------------
    const placed: Placed[] = []
    for (const c of candidates) {
      const box: Placed = {
        left: c.sx - c.w / 2,
        top: c.sy - c.h / 2,
        right: c.sx + c.w / 2,
        bottom: c.sy + c.h / 2,
      }
      const collides = c.named && placed.some((p) => overlaps(p, box))
      const hidden = c.behind || collides
      if (!hidden && c.named) placed.push(box)

      const visible = hidden ? 0 : fade
      c.el.style.transform = `translate3d(${c.sx.toFixed(1)}px, ${c.sy.toFixed(1)}px, 0) translate(-50%, -50%)`
      c.el.style.opacity = visible.toFixed(3)
      // A collapsed dot stays clickable even at low opacity — it is the only way
      // to reach a body on a shell you are not currently reading.
      c.el.style.pointerEvents = c.behind || fade < 0.2 ? 'none' : 'auto'
    }
  })

  return null
}
