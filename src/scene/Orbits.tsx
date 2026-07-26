/*
 * Orbits and sectors — the coordinate system, drawn.
 *
 * A shell's ring does double duty. Normally it is just the path its bodies sit
 * on. But when a cluster-scoped API object is selected, the ring itself lights
 * up, because that is the honest way to draw a Service: it is not a thing in one
 * place, it is a property of the entire shell.
 *
 * The sector guides are the only radial lines in the scene. Two faint spokes per
 * host, so the left sky and the right sky are visibly divided without a heavy
 * wedge sitting behind everything.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import { HOSTS, SHELLS, orbitPoint, type Shell } from '../data/system'
import { P, tempColor } from './palette'

const SEGMENTS = 128

const ringGeometry = (shell: Shell) => {
  const pts: number[] = []
  for (let i = 0; i <= SEGMENTS; i++) {
    const a = (i / SEGMENTS) * 360
    const p = orbitPoint(shell.radius, a, shell.inclination)
    pts.push(p.x, p.y, p.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}

export type RingState = 'idle' | 'active' | 'focus' | 'live'

function ShellRing({ shell, state }: { shell: Shell; state: RingState }) {
  const line = useMemo(() => ringGeometry(shell), [shell])
  const color = state === 'live' ? P.comet : state === 'focus' ? P.core : tempColor(shell.temp)

  const opacity =
    state === 'live' ? 1 : state === 'focus' ? 0.95 : state === 'active' ? 0.62 : 0.24

  return (
    <group>
      <lineLoop geometry={line}>
        <lineBasicMaterial
          color={color}
          transparent
          opacity={opacity}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineLoop>

      {/* A soft band under the ring gives the highlighted orbit real presence,
          which a one-pixel line cannot have at this scale. */}
      {(state === 'focus' || state === 'live') && (
        <mesh
          rotation={[-Math.PI / 2 + shell.inclination * (Math.PI / 180), 0, 0]}
          position={[0, 0, 0]}
        >
          <ringGeometry args={[shell.radius - 1.6, shell.radius + 1.6, SEGMENTS]} />
          <meshBasicMaterial
            color={color}
            transparent
            opacity={0.16}
            side={THREE.DoubleSide}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}
    </group>
  )
}

function SectorGuides({ outerRadius }: { outerRadius: number }) {
  const geometry = useMemo(() => {
    const pts: number[] = []
    for (const host of HOSTS) {
      for (const angle of host.sector) {
        const inner = orbitPoint(14, angle, 0)
        const outer = orbitPoint(outerRadius + 6, angle, 0)
        pts.push(inner.x, inner.y, inner.z, outer.x, outer.y, outer.z)
      }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    return g
  }, [outerRadius])

  return (
    <lineSegments geometry={geometry}>
      <lineBasicMaterial
        color={P.star4}
        transparent
        opacity={0.3}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </lineSegments>
  )
}

export function Orbits({
  activeShell,
  ringStates,
}: {
  activeShell: string
  ringStates: Record<string, RingState>
}) {
  return (
    <group>
      <SectorGuides outerRadius={SHELLS[0].radius} />
      {SHELLS.map((shell) => (
        <ShellRing
          key={shell.id}
          shell={shell}
          state={ringStates[shell.id] ?? (shell.id === activeShell ? 'active' : 'idle')}
        />
      ))}
    </group>
  )
}
