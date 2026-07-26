/*
 * Navigation: wheel, keyboard, deep links, motion preference, playback.
 *
 * A fully-3D page still has to behave like a web page. So:
 *   - the layer you are on is in the URL, and a pasted link lands there
 *   - arrow keys work, and stop working inside a scrollable panel where they
 *     mean something else
 *   - reduced motion is read from the OS, not from a toggle nobody finds
 */

import { useEffect, useRef } from 'react'
import { SHELLS, type ShellId } from '../data/system'
import { useAtlas } from '../store/atlas'

const WHEEL_THRESHOLD = 110
const WHEEL_COOLDOWN = 420
const HOP_INTERVAL = 3800

const isShellId = (v: string): v is ShellId => SHELLS.some((s) => s.id === v)

/** True when the event happened somewhere that owns its own scrolling/keys. */
const inPanel = (target: EventTarget | null) =>
  target instanceof Element && Boolean(target.closest('.inspector'))

export function useNavigation() {
  const acc = useRef(0)
  const lastStep = useRef(0)

  // --- reduced motion ----------------------------------------------------
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => {
      useAtlas.getState().setReducedMotion(mq.matches)
      // Auto-advancing a narration is motion too. If the OS asks for less of
      // it, the traversal waits to be stepped by hand.
      if (mq.matches) useAtlas.getState().setPlaying(false)
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [])

  // --- deep link in, deep link out ---------------------------------------
  useEffect(() => {
    const fromHash = window.location.hash.replace('#', '')
    if (isShellId(fromHash)) useAtlas.getState().setShell(fromHash)

    return useAtlas.subscribe((state, prev) => {
      if (state.phase === 'atlas' && state.activeShell !== prev.activeShell) {
        history.replaceState(null, '', `#${state.activeShell}`)
      }
    })
  }, [])

  // --- wheel -------------------------------------------------------------
  useEffect(() => {
    const onWheel = (e: WheelEvent) => {
      if (inPanel(e.target)) return
      const now = performance.now()
      acc.current += e.deltaY
      if (Math.abs(acc.current) < WHEEL_THRESHOLD) return
      if (now - lastStep.current < WHEEL_COOLDOWN) {
        acc.current = 0
        return
      }
      const dir = Math.sign(acc.current)
      acc.current = 0
      lastStep.current = now

      const { phase, enterAtlas, stepShell } = useAtlas.getState()
      if (phase === 'hero') {
        if (dir > 0) enterAtlas()
        return
      }
      stepShell(dir)
    }
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => window.removeEventListener('wheel', onWheel)
  }, [])

  // --- keyboard ----------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useAtlas.getState()

      if (e.key === 'Escape') {
        if (s.traversalId) s.stopTraversal()
        else if (s.selected) s.select(null)
        return
      }

      if (e.key === 't' || e.key === 'T') {
        if (!s.traversalId) s.startTraversal()
        return
      }

      if (inPanel(e.target)) return

      switch (e.key) {
        case 'ArrowDown':
        case 'PageDown':
          e.preventDefault()
          if (s.phase === 'hero') s.enterAtlas()
          else s.stepShell(1)
          break
        case 'ArrowUp':
        case 'PageUp':
          e.preventDefault()
          s.stepShell(-1)
          break
        case 'ArrowRight':
          if (s.traversalId) {
            e.preventDefault()
            s.setPlaying(false)
            s.stepHop(1)
          }
          break
        case 'ArrowLeft':
          if (s.traversalId) {
            e.preventDefault()
            s.setPlaying(false)
            s.stepHop(-1)
          }
          break
        default:
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // --- traversal playback ------------------------------------------------
  const playing = useAtlas((s) => s.playing)
  const traversalId = useAtlas((s) => s.traversalId)
  const hopIndex = useAtlas((s) => s.hopIndex)

  useEffect(() => {
    if (!playing || !traversalId) return
    const id = window.setTimeout(() => useAtlas.getState().stepHop(1), HOP_INTERVAL)
    return () => window.clearTimeout(id)
  }, [playing, traversalId, hopIndex])
}
