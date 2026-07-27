/*
 * The camera.
 *
 * One rule governs this file: THE AZIMUTH IS FIXED. The left sky is pve-dell and
 * the right sky is pve-asrock, and that mapping is how a reader knows which
 * machine a body belongs to. A camera that orbits freely would silently destroy
 * the page's main claim, so it does not orbit. It only sways, gently, in the
 * hero, and always settles back to the canonical angle.
 *
 * What does change is distance and tilt. Selecting a shell frames that shell, and
 * going inward tilts lower so the system reads as three-dimensional rather than
 * as a flat dial.
 */

import { useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { componentById, positionOf } from '../data/components'
import { SHELLS, shellById, type ShellId } from '../data/system'
import { viewState } from './viewState'

/** Camera on the +z side: world -x reads left, +x reads right. Never changes. */
const AZIMUTH = 90
const SWAY = 13

const DEG = Math.PI / 180
const TILT_HERO = 57 * DEG
const TILT_SHELL = 44 * DEG

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Distance needed to fit a given orbital radius in frame, given the aspect. */
const fitDistance = (radius: number, aspect: number, fovDeg: number) => {
  const halfFov = (fovDeg / 2) * DEG
  const usable = Math.min(aspect, 1.65)
  return (radius / (Math.tan(halfFov) * usable)) * 1.16
}

export function CameraRig({
  activeShell,
  hero,
  focusId,
  reducedMotion,
}: {
  activeShell: ShellId
  hero: boolean
  focusId: string | null
  reducedMotion: boolean
}) {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const dist = useRef(fitDistance(SHELLS[0].radius, 1.7, 45))
  const tilt = useRef(TILT_HERO)
  const az = useRef(AZIMUTH)
  const target = useRef({ x: 0, z: 0 })
  const sheet = useRef(0)

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const aspect = 'aspect' in camera ? (camera.aspect as number) : 1.7
    const fov = 'fov' in camera ? (camera.fov as number) : 45

    // --- what to frame -------------------------------------------------
    const shell = shellById(activeShell)
    // Inner shells are tiny; never zoom so far in that the system disappears.
    const framedRadius = hero ? SHELLS[0].radius : Math.max(shell.radius * 1.32, 26)
    // The sheet eats vertical room, so back off enough that the disc still fits
    // above it rather than being cropped by it.
    sheet.current = lerp(sheet.current, viewState.sheet, reducedMotion ? 1 : Math.min(1, delta * 5))
    const targetDist = fitDistance(framedRadius, aspect, fov) * (1 + sheet.current * 0.62)
    const targetTilt = hero ? TILT_HERO : TILT_SHELL

    // Pan only part of the way towards a focused body, so its neighbours — and
    // the shell it sits on — stay in frame.
    const focusPos = focusId ? positionOf(componentById(focusId)) : null
    const tx = focusPos ? focusPos.x * 0.3 : 0
    const tz = focusPos ? focusPos.z * 0.3 : 0

    // --- ease ----------------------------------------------------------
    const k = reducedMotion ? 1 : Math.min(1, delta * 2.6)
    const prevDist = dist.current
    dist.current = lerp(dist.current, targetDist, k)
    tilt.current = lerp(tilt.current, targetTilt, k)
    target.current.x = lerp(target.current.x, tx, k)
    target.current.z = lerp(target.current.z, tz, k)

    const desiredAz = hero
      ? AZIMUTH + Math.sin(state.clock.elapsedTime * 0.075) * SWAY
      : AZIMUTH
    az.current = reducedMotion ? AZIMUTH : lerp(az.current, desiredAz, Math.min(1, delta * 1.1))

    // --- place ---------------------------------------------------------
    const a = az.current * DEG
    const d = dist.current
    camera.position.set(
      target.current.x + Math.cos(a) * Math.cos(tilt.current) * d,
      Math.sin(tilt.current) * d,
      target.current.z + Math.sin(a) * Math.cos(tilt.current) * d,
    )
    camera.lookAt(target.current.x, 0, target.current.z)

    // A lens shift, not a world-space nudge. Offsetting the projection keeps the
    // system horizontally centred — which is the whole basis of "left sky is one
    // host, right sky is the other" — while lifting it clear of the sheet.
    if ('setViewOffset' in camera && 'clearViewOffset' in camera) {
      const perspective = camera as THREE.PerspectiveCamera
      if (sheet.current > 0.001) {
        perspective.setViewOffset(
          size.width,
          size.height,
          0,
          (sheet.current * size.height) / 2,
          size.width,
          size.height,
        )
      } else if (perspective.view?.enabled) {
        perspective.clearViewOffset()
      }
    }

    // --- labels --------------------------------------------------------
    // Text sliding across a moving 3D scene is unreadable, so labels fade out
    // while the camera travels and fade back in once it has settled.
    const moving = Math.abs(targetDist - prevDist) > 0.35
    const want = hero ? 0 : moving ? 0.15 : 1
    viewState.labels = reducedMotion ? want : lerp(viewState.labels, want, Math.min(1, delta * 9))
  })

  return null
}
