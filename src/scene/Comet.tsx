/*
 * The comet — the one place --comet is allowed.
 *
 * A request is drawn as a body on a trajectory rather than a line between boxes,
 * because that is what it is: something crossing a system, spending time in each
 * shell, and ending up somewhere physical. The path is a Catmull-Rom curve
 * through the hop positions, lifted off the orbital plane in the middle so the
 * arc reads in three dimensions rather than as a scribble on a disc.
 *
 * The whole trajectory is visible from the start, faintly. You should be able to
 * see where a request is going before it gets there — that is the difference
 * between a diagram that teaches and one that only reveals.
 */

import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { angleOf, componentById, positionOf } from '../data/components'
import { orbitPoint, shellById } from '../data/system'
import type { Traversal } from '../data/traversals'
import { glowTexture, P } from './palette'

const SAMPLES = 360

/**
 * A cluster-scoped object exists at every angle of its orbit, so a request should
 * cross its ring wherever it happens to be passing — not at the fixed angle the
 * ring's label is parked at. Without this the comet dives to the bottom of the
 * disc and back three separate times, which looks like a routing mistake and is
 * not what the data means.
 */
const hopPositions = (traversal: Traversal) => {
  const raw = traversal.hops.map((hop) => componentById(hop.component))
  return raw.map((component, i) => {
    if (component.kind !== 'ring') return positionOf(component)
    const shell = shellById(component.shell)
    // Take the bearing from whichever neighbouring hop has a real location.
    const neighbour = raw[i - 1] ?? raw[i + 1]
    const angle = neighbour && neighbour.kind !== 'ring' ? angleOf(neighbour) : 90
    return orbitPoint(shell.radius, angle, shell.inclination)
  })
}

const buildCurve = (traversal: Traversal) => {
  const n = traversal.hops.length
  const points = hopPositions(traversal).map((p, i) => {
    // Lift the middle of the flight above the plane; leave the ends on it, since
    // a request really does start and finish somewhere concrete.
    const edge = i === 0 || i === n - 1
    const lift = edge ? 0.8 : 3.2 + Math.sin((i / (n - 1)) * Math.PI) * 3.5
    return new THREE.Vector3(p.x, p.y + lift, p.z)
  })
  // Centripetal, not uniform: the hops are very unevenly spaced (a jump from the
  // edge shell to the core is ~90 units, a step between neighbours is ~17), and
  // uniform Catmull-Rom overshoots hard on input like that — it threw big loops
  // right off the outer shell. Centripetal parameterisation is the standard fix
  // and guarantees no cusps or self-intersections.
  return new THREE.CatmullRomCurve3(points, false, 'centripetal')
}

/** Segment pairs rather than a strip: `lineSegments` is the one line primitive
 *  R3F exposes without a name collision against SVG's <line>. */
const segmentsAlong = (
  curve: THREE.CatmullRomCurve3,
  from: number,
  to: number,
  count: number,
) => {
  const pts: number[] = []
  let prev = curve.getPoint(from)
  for (let i = 1; i <= count; i++) {
    const t = from + ((to - from) * i) / count
    const next = curve.getPoint(t)
    pts.push(prev.x, prev.y, prev.z, next.x, next.y, next.z)
    prev = next
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
  return g
}

export function Comet({
  traversal,
  hopIndex,
  reducedMotion,
}: {
  traversal: Traversal
  hopIndex: number
  reducedMotion: boolean
}) {
  const curve = useMemo(() => buildCurve(traversal), [traversal])
  const hopCount = traversal.hops.length
  const targetT = hopCount > 1 ? hopIndex / (hopCount - 1) : 1

  const full = useMemo(() => segmentsAlong(curve, 0, 1, SAMPLES), [curve])
  const seed = useMemo(() => segmentsAlong(curve, 0, 0.002, 2), [curve])

  const progress = useRef(reducedMotion ? targetT : 0)
  const head = useRef<THREE.Group>(null)
  const trail = useRef<THREE.LineSegments>(null)
  const halo = useRef<THREE.Sprite>(null)

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    progress.current = reducedMotion
      ? targetT
      : progress.current + (targetT - progress.current) * Math.min(1, delta * 3.2)

    const t = Math.max(0.002, Math.min(1, progress.current))
    if (head.current) head.current.position.copy(curve.getPoint(t))

    if (halo.current && !reducedMotion) {
      const pulse = 1 + Math.sin(performance.now() / 190) * 0.16
      halo.current.scale.setScalar(9 * pulse)
    }

    // Rebuilding the trail every frame is affordable at this sample count, and
    // avoids a custom shader just to animate how much of a line is drawn.
    if (trail.current) {
      const next = segmentsAlong(curve, 0, t, Math.max(2, Math.round(SAMPLES * t)))
      trail.current.geometry.dispose()
      trail.current.geometry = next
    }
  })

  return (
    <group>
      {/* Where it is going. */}
      <lineSegments geometry={full}>
        <lineBasicMaterial
          color={P.comet}
          transparent
          opacity={0.22}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      {/* Where it has been. */}
      <lineSegments ref={trail} geometry={seed}>
        <lineBasicMaterial
          color={P.comet}
          transparent
          opacity={0.95}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </lineSegments>

      <group ref={head}>
        <mesh>
          <sphereGeometry args={[0.75, 20, 16]} />
          <meshBasicMaterial color="#ffe8f2" />
        </mesh>
        <sprite ref={halo} scale={[9, 9, 1]}>
          <spriteMaterial
            map={glowTexture()}
            color={P.comet}
            transparent
            opacity={0.85}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      </group>
    </group>
  )
}
