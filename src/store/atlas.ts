/*
 * Atlas state.
 *
 * Only discrete state lives here. Anything that changes every frame — camera
 * distance, halo pulse, how much of the comet trail is drawn — is interpolated
 * inside useFrame against these targets and never written back, because a store
 * write per frame would re-render the whole overlay sixty times a second for no
 * reason.
 */

import { create } from 'zustand'
import { SHELLS, type ShellId } from '../data/system'
import { TRAVERSALS, traversalById } from '../data/traversals'
import { componentById } from '../data/components'

export type Phase = 'hero' | 'atlas'

interface AtlasState {
  /** The hero is its own phase: the system is visible but not yet annotated. */
  phase: Phase
  activeShell: ShellId
  hovered: string | null
  /** Component id whose inspector panel is open. */
  selected: string | null
  /** Concept id shown in the inspector, if any. */
  concept: string | null
  /** Incident id shown in the inspector. Takes over the panel while set. */
  incident: string | null
  traversalId: string | null
  hopIndex: number
  playing: boolean
  reducedMotion: boolean

  enterAtlas: () => void
  setShell: (id: ShellId) => void
  stepShell: (delta: number) => void
  hover: (id: string | null) => void
  select: (id: string | null) => void
  openConcept: (id: string | null) => void
  openIncident: (id: string | null) => void
  startTraversal: (id?: string) => void
  stopTraversal: () => void
  stepHop: (delta: number) => void
  setPlaying: (playing: boolean) => void
  setReducedMotion: (value: boolean) => void
}

export const useAtlas = create<AtlasState>((set, get) => ({
  phase: 'hero',
  activeShell: 'a00',
  hovered: null,
  selected: null,
  concept: null,
  incident: null,
  traversalId: null,
  hopIndex: 0,
  playing: false,
  reducedMotion: false,

  enterAtlas: () => set({ phase: 'atlas' }),

  // Picking a shell by hand means you have stopped watching the request, so the
  // traversal ends rather than fighting you for the camera.
  // Choosing a shell means "show me this shell" — so it clears whatever concept
  // or incident was being read, rather than leaving stale text under a new title.
  setShell: (id) =>
    set({
      phase: 'atlas',
      activeShell: id,
      traversalId: null,
      playing: false,
      hopIndex: 0,
      selected: null,
      concept: null,
      incident: null,
    }),

  /** Positive delta moves inward, towards the metal. */
  stepShell: (delta) => {
    const i = SHELLS.findIndex((s) => s.id === get().activeShell)
    const next = Math.min(SHELLS.length - 1, Math.max(0, i + delta))
    set({ phase: 'atlas', activeShell: SHELLS[next].id })
  },

  hover: (id) => set({ hovered: id }),

  select: (id) => {
    if (id === null) return set({ selected: null, concept: null, incident: null })
    const component = componentById(id)
    set({
      phase: 'atlas',
      selected: id,
      activeShell: component.shell,
      concept: component.conceptId ?? null,
      incident: null,
    })
  },

  openConcept: (id) => set({ concept: id, incident: null }),
  openIncident: (id) => set({ incident: id }),

  startTraversal: (id) => {
    const traversal = traversalById(id ?? TRAVERSALS[0].id)
    if (!traversal) return
    const first = componentById(traversal.hops[0].component)
    set({
      phase: 'atlas',
      traversalId: traversal.id,
      hopIndex: 0,
      playing: !get().reducedMotion,
      activeShell: first.shell,
      selected: null,
      incident: null,
      concept: traversal.hops[0].conceptId ?? null,
    })
  },

  stopTraversal: () => set({ traversalId: null, playing: false, hopIndex: 0 }),

  stepHop: (delta) => {
    const { traversalId, hopIndex } = get()
    const traversal = traversalId ? traversalById(traversalId) : null
    if (!traversal) return
    const next = hopIndex + delta
    if (next < 0) return
    if (next >= traversal.hops.length) return set({ playing: false })
    const hop = traversal.hops[next]
    set({
      hopIndex: next,
      activeShell: componentById(hop.component).shell,
      concept: hop.conceptId ?? get().concept,
      incident: null,
    })
  },

  setPlaying: (playing) => set({ playing }),
  setReducedMotion: (value) => set({ reducedMotion: value }),
}))

/** The body the scene should currently be pointing at, if any. */
export const focusedComponentId = (s: AtlasState): string | null => {
  if (s.traversalId) {
    const t = traversalById(s.traversalId)
    return t ? t.hops[s.hopIndex].component : null
  }
  return s.selected
}
