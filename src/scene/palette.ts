/*
 * The scene's copy of the palette, plus the glow sprite everything luminous is
 * built from.
 *
 * WebGL cannot read CSS custom properties, so these hex values are duplicated
 * from src/styles/theme.css. If one side changes, change the other — nothing
 * keeps them honest automatically.
 *
 * There is no post-processing bloom pass here on purpose. A radial-gradient
 * sprite with additive blending gives the same halo for a fraction of the frame
 * cost, and it degrades gracefully on integrated graphics — which matters, since
 * the machine most likely to open this page is the laptop being described.
 */

import * as THREE from 'three'

export const P = {
  void: '#04070f',
  deep: '#080e20',
  deeper: '#0b1330',
  nebula: '#1a1c4a',
  haze: '#232a5c',

  core: '#ffe2b0',
  warm: '#f0a94a',
  solar: '#d98a5c',
  temperate: '#8fb6d8',
  cool: '#62b8dd',
  ice: '#a8dcf0',

  star: '#eef2ff',
  star3: '#7d88ad',
  star4: '#565f84',

  comet: '#ff4f9a',
  forbid: '#ff5f43',
} as const

export type TempKey = 'core' | 'warm' | 'solar' | 'temperate' | 'cool' | 'ice'

export const tempColor = (t: TempKey) => P[t]

/** A soft circular falloff, used for every halo, the nebula, and the comet trail. */
const makeGlow = (stops: [number, string][]) => {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [offset, color] of stops) g.addColorStop(offset, color)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

let glowTex: THREE.Texture | null = null
/** Tight halo for bodies: bright centre, fast falloff. */
export const glowTexture = () => {
  glowTex ??= makeGlow([
    [0, 'rgba(255,255,255,1)'],
    [0.18, 'rgba(255,255,255,0.55)'],
    [0.45, 'rgba(255,255,255,0.13)'],
    [1, 'rgba(255,255,255,0)'],
  ])
  return glowTex
}

let starTex: THREE.Texture | null = null
/** Points are square primitives; this is what makes a star round. */
export const starTexture = () => {
  starTex ??= makeGlow([
    [0, 'rgba(255,255,255,1)'],
    [0.32, 'rgba(255,255,255,0.9)'],
    [0.55, 'rgba(255,255,255,0.25)'],
    [1, 'rgba(255,255,255,0)'],
  ])
  return starTex
}

let cloudTex: THREE.Texture | null = null
/** Wide, formless falloff for nebula clouds. */
export const cloudTexture = () => {
  cloudTex ??= makeGlow([
    [0, 'rgba(255,255,255,0.5)'],
    [0.35, 'rgba(255,255,255,0.2)'],
    [0.7, 'rgba(255,255,255,0.05)'],
    [1, 'rgba(255,255,255,0)'],
  ])
  return cloudTex
}
