/*
 * Bodies.
 *
 * Read this next to the `kind` comment in data/components.ts — the shapes carry
 * meaning. Two rules matter most:
 *
 *   Stars emit. Everything else is lit by them, from two real point lights at
 *   the two hosts. So a planet's shading tells you which machine it belongs to
 *   even with every label hidden.
 *
 *   Nothing orbits. The positions are static because this is a map you point at
 *   and read, not an animation you wait for. The only thing that moves through
 *   the system is a request.
 */

import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { COMPONENTS, angleOf, positionOf, type BodyKind, type Component } from '../data/components'
import { HOSTS, orbitPoint, shellById, type ShellId } from '../data/system'
import { glowTexture, P, tempColor } from './palette'

export type BodyState = 'dim' | 'idle' | 'hover' | 'focus' | 'live'

const RADIUS: Record<BodyKind, number> = {
  star: 3.6,
  planet: 2.1,
  body: 0.95,
  beacon: 1.25,
  forbidden: 1.4,
  ringlet: 0,
  shield: 0,
  ring: 0,
}

/**
 * Where a body's DOM label sits.
 *
 * A single vertical lift is not enough near the centre: the metal shell has a
 * radius of 9, so four labels would land inside 20 world units of each other and
 * pile up on the stars. Labels therefore get a radial push outward as well, which
 * separates them along the one axis that has room.
 */
const LABEL_LIFT: Record<BodyKind, number> = {
  star: 6,
  planet: 4.4,
  body: 2.6,
  beacon: 3.2,
  forbidden: 4,
  ringlet: 13,
  shield: 4.4,
  ring: 1.2,
}

/** Outward push along the body's own bearing, in world units. */
const LABEL_PUSH: Record<BodyKind, number> = {
  star: 0,
  planet: 0,
  body: 0,
  beacon: 0,
  forbidden: 4,
  ringlet: 7,
  shield: 0,
  // Ring labels otherwise sit on the orbit line among that shell's bodies.
  ring: 8,
}

export const labelPosition = (component: Component) => {
  const shell = shellById(component.shell)
  const push = LABEL_PUSH[component.kind]
  const base =
    push === 0
      ? positionOf(component)
      : orbitPoint(
          (component.kind === 'forbidden' ? shell.radius + 7 : shell.radius) + push,
          angleOf(component),
          shell.inclination,
        )
  return { x: base.x, y: base.y + LABEL_LIFT[component.kind], z: base.z }
}

const bodyColor = (c: Component, state: BodyState) => {
  if (state === 'live') return P.comet
  if (c.kind === 'forbidden') return P.forbid
  if (c.kind === 'star') return P.core
  if (state === 'focus' || state === 'hover') return P.star
  return tempColor(shellById(c.shell).temp)
}

const stateOpacity = (state: BodyState) =>
  state === 'dim' ? 0.5 : state === 'idle' ? 0.9 : 1

function Halo({
  color,
  size,
  opacity,
}: {
  color: string
  size: number
  opacity: number
}) {
  return (
    <sprite scale={[size, size, 1]}>
      <spriteMaterial
        map={glowTexture()}
        color={color}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </sprite>
  )
}

/** A physical disk: an accretion ring hugging its star. */
function Ringlet({ component, state }: { component: Component; state: BodyState }) {
  const star = component.around ? COMPONENTS.find((c) => c.id === component.around) : undefined
  const pos = star ? positionOf(star) : positionOf(component)
  const bright = state !== 'dim'
  // Two ringlets on one star must not be coplanar or they read as one disk.
  const tilt = component.id === 'lh-hdd' ? 0.55 : 0.25

  return (
    <group position={[pos.x, pos.y, pos.z]} rotation={[-Math.PI / 2 + tilt, 0, tilt]}>
      <mesh>
        <torusGeometry args={[RADIUS.star + 2.6, 0.16, 8, 96]} />
        <meshBasicMaterial
          color={state === 'focus' || state === 'hover' ? P.star : P.warm}
          transparent
          opacity={bright ? 0.85 : 0.4}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

/** A NetworkPolicy: a containment field, visibly wrapped around one pod. */
function Shield({ component, state }: { component: Component; state: BodyState }) {
  const inner = component.around ? COMPONENTS.find((c) => c.id === component.around) : undefined
  const pos = inner ? positionOf(inner) : positionOf(component)
  const bright = state === 'focus' || state === 'hover' || state === 'live'
  const mesh = useRef<THREE.Mesh>(null)

  useFrame((_, delta) => {
    if (mesh.current) mesh.current.rotation.y += delta * 0.25
  })

  return (
    <group position={[pos.x, pos.y, pos.z]}>
      <mesh ref={mesh}>
        <icosahedronGeometry args={[RADIUS.body * 2.6, 1]} />
        <meshBasicMaterial
          color={state === 'live' ? P.comet : P.warm}
          wireframe
          transparent
          opacity={bright ? 0.7 : state === 'dim' ? 0.14 : 0.3}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
    </group>
  )
}

/** The off-limits NVMe: a dark body inside a red exclusion ring. */
function Forbidden({ component, state }: { component: Component; state: BodyState }) {
  const pos = positionOf(component)
  const bright = state !== 'dim'

  return (
    <group position={[pos.x, pos.y, pos.z]}>
      <mesh>
        <sphereGeometry args={[RADIUS.forbidden, 20, 16]} />
        <meshBasicMaterial color="#1a0d0c" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <torusGeometry args={[RADIUS.forbidden + 1.5, 0.13, 8, 64]} />
        <meshBasicMaterial
          color={P.forbid}
          transparent
          opacity={bright ? 0.95 : 0.5}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <Halo color={P.forbid} size={RADIUS.forbidden * 6} opacity={bright ? 0.4 : 0.16} />
    </group>
  )
}

function Body({ component, state }: { component: Component; state: BodyState }) {
  const pos = positionOf(component)
  const radius = RADIUS[component.kind] * (component.scale ?? 1)
  const color = bodyColor(component, state)
  const opacity = stateOpacity(state)
  const emissive = component.kind === 'star' || component.kind === 'body' || component.kind === 'beacon'

  // Deliberately scaled to zero. Drawn as a cold outline with no halo, because a
  // body that emits nothing is exactly what "running no processes" looks like —
  // and Prometheus being off is a decision worth seeing rather than hiding.
  if (component.status === 'stopped') {
    return (
      <group position={[pos.x, pos.y, pos.z]}>
        <mesh>
          <sphereGeometry args={[radius, 20, 14]} />
          <meshBasicMaterial color="#141a2e" />
        </mesh>
        <mesh>
          <sphereGeometry args={[radius * 1.5, 12, 8]} />
          <meshBasicMaterial
            color={state === 'focus' || state === 'hover' ? P.star : P.star4}
            wireframe
            transparent
            opacity={state === 'dim' ? 0.3 : 0.7}
            depthWrite={false}
          />
        </mesh>
      </group>
    )
  }

  const isStar = component.kind === 'star'
  const haloSize = radius * (state === 'focus' || state === 'live' ? 8 : 5.5)
  const haloOpacity = state === 'dim' ? 0.16 : state === 'idle' ? 0.32 : 0.6

  return (
    <group position={[pos.x, pos.y, pos.z]}>
      <mesh>
        <sphereGeometry args={[radius, 28, 20]} />
        {emissive ? (
          // A star's disc is white-hot; the colour lives in the corona around it.
          <meshBasicMaterial color={isStar ? '#fffaf0' : color} transparent opacity={opacity} />
        ) : (
          // Planets are lit rather than emissive, so their shading points back at
          // the host that owns them.
          <meshLambertMaterial
            color={color}
            emissive={new THREE.Color(color).multiplyScalar(0.12)}
            transparent
            opacity={opacity}
          />
        )}
      </mesh>

      {isStar ? (
        // Three stacked halos, not one. A single sprite gives a flat disc with a
        // hard edge; layering a tight photosphere, a mid glow and a wide corona
        // is what actually reads as something emitting light.
        <>
          <Halo color="#fff6e2" size={radius * 3.4} opacity={0.85} />
          <Halo color={P.core} size={radius * 7} opacity={0.55} />
          <Halo color={P.warm} size={radius * 15} opacity={0.3} />
        </>
      ) : (
        <Halo color={color} size={haloSize} opacity={haloOpacity} />
      )}
    </group>
  )
}

/** One point light per host, positioned at its star. */
export function StarLights() {
  return (
    <>
      {HOSTS.map((h) => {
        const p = orbitPoint(shellById('a06').radius, h.starAngle, 0)
        return (
          <pointLight
            key={h.id}
            position={[p.x, p.y, p.z]}
            color={P.core}
            intensity={h.id === 'dell' ? 900 : 620}
            distance={0}
            decay={2}
          />
        )
      })}
      {/* Just enough fill that a planet's dark side is not a hole. */}
      <ambientLight intensity={0.5} color={P.temperate} />
    </>
  )
}

export function Bodies({
  activeShell,
  hovered,
  focused,
  liveId,
}: {
  activeShell: ShellId
  hovered: string | null
  focused: string | null
  liveId: string | null
}) {
  const items = useMemo(() => COMPONENTS.filter((c) => c.kind !== 'ring'), [])

  return (
    <group>
      {items.map((c) => {
        let state: BodyState = c.shell === activeShell ? 'idle' : 'dim'
        // Stars and planets are never dimmed: they are the frame of reference.
        if (c.kind === 'star' || c.kind === 'planet') state = 'idle'
        if (c.id === hovered) state = 'hover'
        if (c.id === focused) state = 'focus'
        if (c.id === liveId) state = 'live'

        if (c.kind === 'ringlet') return <Ringlet key={c.id} component={c} state={state} />
        if (c.kind === 'shield') return <Shield key={c.id} component={c} state={state} />
        if (c.kind === 'forbidden') return <Forbidden key={c.id} component={c} state={state} />
        return <Body key={c.id} component={c} state={state} />
      })}
    </group>
  )
}
