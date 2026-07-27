/*
 * The WebGL scene.
 *
 * No OrbitControls, no raycasting, no pointer events on the canvas: the camera is
 * driven entirely by application state, and every hit target is a DOM element
 * floating above. That keeps the frame cost to geometry and keeps the page
 * operable with a keyboard.
 */

import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { COMPONENTS } from '../data/components'
import { SHELLS } from '../data/system'
import { traversalById } from '../data/traversals'
import { focusedComponentId, useAtlas } from '../store/atlas'
import { Bodies, StarLights } from './Bodies'
import { CameraRig } from './CameraRig'
import { Comet } from './Comet'
import { Orbits, type RingState } from './Orbits'
import { P } from './palette'
import { Projector } from './Projector'
import { Sky } from './Sky'
import { Vitals } from './Vitals'
import { api } from '../api/client'
import { useResource } from '../api/useResource'

/**
 * A cluster-scoped object is drawn as its whole orbit, so selecting one has to
 * light up a ring rather than a body. This works out which shells are lit.
 */
const ringStatesFor = (focused: string | null, liveId: string | null, hovered: string | null) => {
  const states: Record<string, RingState> = {}
  for (const c of COMPONENTS) {
    if (c.kind !== 'ring') continue
    if (c.id === liveId) states[c.shell] = 'live'
    else if (c.id === focused) states[c.shell] = 'focus'
    else if (c.id === hovered && states[c.shell] === undefined) states[c.shell] = 'active'
  }
  return states
}

export function Scene() {
  // Host load is drawn on the hosts, so the scene needs the figures. The client
  // shares one in-flight request with the top bar rather than issuing a second.
  const metrics = useResource(() => api.metrics())
  const phase = useAtlas((s) => s.phase)
  const activeShell = useAtlas((s) => s.activeShell)
  const hovered = useAtlas((s) => s.hovered)
  const traversalId = useAtlas((s) => s.traversalId)
  const hopIndex = useAtlas((s) => s.hopIndex)
  const reducedMotion = useAtlas((s) => s.reducedMotion)
  const focused = useAtlas(focusedComponentId)

  const traversal = traversalId ? traversalById(traversalId) : null
  const liveId = traversal ? traversal.hops[hopIndex].component : null
  const ringStates = ringStatesFor(focused, liveId, hovered)

  return (
    <Canvas
      // The canvas is scenery. Everything interactive is in the overlay above it.
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none' }}
      camera={{ fov: 45, near: 1, far: 1200, position: [0, 120, 180] }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      onCreated={({ gl, scene }) => {
        // Additive halos blow out fast in linear space; a modest tone map keeps
        // the bright cores from turning into white discs.
        gl.toneMapping = THREE.ACESFilmicToneMapping
        gl.toneMappingExposure = 1.05
        scene.background = new THREE.Color(P.void)
      }}
    >
      <Sky reducedMotion={reducedMotion} />
      <StarLights />

      <Orbits activeShell={activeShell} ringStates={ringStates} />
      <Vitals metrics={metrics.status === 'ready' ? metrics.data : null} />
      <Bodies
        activeShell={activeShell}
        hovered={hovered}
        focused={focused}
        liveId={liveId}
      />
      {traversal && (
        <Comet traversal={traversal} hopIndex={hopIndex} reducedMotion={reducedMotion} />
      )}

      <CameraRig
        activeShell={activeShell}
        hero={phase === 'hero'}
        focusId={focused ?? liveId}
        reducedMotion={reducedMotion}
      />
      <Projector />
    </Canvas>
  )
}

export const SHELL_COUNT = SHELLS.length
