/*
 * The backdrop: starfield and nebula.
 *
 * Both are deliberately quiet. They exist to give the void depth so the orbits
 * read as suspended in something, and to keep the composition from being a
 * diagram on a black rectangle. Neither carries information, so neither is
 * allowed to compete: the nebula sits below the orbital plane and the stars are
 * sub-pixel most of the time.
 */

import { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { cloudTexture, P, starTexture } from './palette'

function Starfield({ count = 1400 }: { count?: number }) {
  const geometry = useMemo(() => {
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const warm = new THREE.Color(P.core)
    const cold = new THREE.Color(P.ice)
    const plain = new THREE.Color(P.star)

    for (let i = 0; i < count; i++) {
      // Distribute on a shell well outside the system so nothing ever occludes a
      // body, and jitter the radius so it does not read as a wall. The floor
      // matters: the camera sits ~170 out, and a point that strays inside that
      // gets magnified by sizeAttenuation into an obvious blob.
      const r = 340 + Math.random() * 380
      const theta = Math.random() * Math.PI * 2
      const phi = Math.acos(2 * Math.random() - 1)
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi) * 0.8
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)

      const roll = Math.random()
      const c = roll > 0.9 ? warm : roll > 0.78 ? cold : plain
      const dim = 0.35 + Math.random() * 0.65
      colors[i * 3] = c.r * dim
      colors[i * 3 + 1] = c.g * dim
      colors[i * 3 + 2] = c.b * dim
    }

    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [count])

  return (
    <points geometry={geometry}>
      <pointsMaterial
        map={starTexture()}
        alphaMap={starTexture()}
        size={3.4}
        sizeAttenuation
        vertexColors
        transparent
        opacity={0.95}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  )
}

interface Cloud {
  position: [number, number, number]
  scale: number
  color: string
  opacity: number
}

function Nebula({ reducedMotion }: { reducedMotion: boolean }) {
  const tex = cloudTexture()
  const group = useRef<THREE.Group>(null)

  const clouds = useMemo<Cloud[]>(
    () => [
      { position: [-120, -40, -110], scale: 300, color: P.nebula, opacity: 0.5 },
      { position: [140, -55, -80], scale: 260, color: P.haze, opacity: 0.34 },
      { position: [40, -70, 150], scale: 320, color: '#2b1d4d', opacity: 0.4 },
      { position: [-160, -30, 90], scale: 220, color: '#14294f', opacity: 0.36 },
    ],
    [],
  )

  useFrame((_, delta) => {
    if (!group.current || reducedMotion) return
    // Barely perceptible, and that is the intent: it should read as depth on a
    // second look, not as an animation on the first.
    group.current.rotation.y += delta * 0.006
  })

  return (
    <group ref={group}>
      {clouds.map((c, i) => (
        <sprite key={i} position={c.position} scale={[c.scale, c.scale, 1]}>
          <spriteMaterial
            map={tex}
            color={c.color}
            transparent
            opacity={c.opacity}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      ))}
    </group>
  )
}

export function Sky({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <>
      <Nebula reducedMotion={reducedMotion} />
      <Starfield />
    </>
  )
}
