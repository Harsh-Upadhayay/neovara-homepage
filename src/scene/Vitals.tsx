/*
 * Host vitals, drawn on the host.
 *
 * The stars already ARE the two machines, so their load belongs on them rather
 * than in a panel somewhere else claiming to be about them. Three flat gauge
 * arcs ring each star — CPU, RAM, disk, innermost out — swept from a fixed start
 * angle in proportion to the value.
 *
 * Two rules keep them honest:
 *
 *   A missing metric draws the empty track and no fill. When Prometheus is down
 *   (it is currently at replicas: 0) the gauge must read "unknown", not zero. A
 *   dial resting at zero because nothing is scraping is worse than no dial.
 *
 *   Past 90% the arc turns oxide red — the same colour as the off-limits NVMe,
 *   and used here for the same reason: this is the constraint, look at it. The
 *   Dell disk sits at 94%, which is the single most important number about this
 *   cluster and should be visible without reading a word.
 */

import { useMemo } from 'react'
import * as THREE from 'three'
import type { MetricInfo } from '../api/types'
import { HOSTS, orbitPoint, shellById } from '../data/system'
import { P } from './palette'

const DEG = Math.PI / 180

/*
 * A 270° gauge. The 90° gap is aimed at the OTHER star, which is what keeps two
 * sets of arcs from tangling in the space between the hosts — they open away
 * from each other instead of overlapping.
 */
const SWEEP = 270 * DEG
const GAP_TOWARDS: Record<string, number> = {
  dell: 45 * DEG, // gap centred on +x, i.e. facing pve-asrock
  asrock: 225 * DEG, // gap centred on -x, i.e. facing pve-dell
}

/** Innermost to outermost. Order is fixed so the rings are readable positionally. */
/*
 * Pushed well clear of the star's corona and of its accretion ringlets — a disk
 * and a disk-usage gauge sitting at the same radius read as the same object,
 * which is exactly the confusion to avoid.
 */
const TRACKS = [
  { key: 'cpu', color: P.cool, gap: 3.4 },
  { key: 'ram', color: P.temperate, gap: 4.4 },
  { key: 'disk', color: P.warm, gap: 5.4 },
] as const

const STAR_RADIUS = { dell: 3.6 * 1.3, asrock: 3.6 }

const metricFor = (metrics: MetricInfo[], key: string, host: string) =>
  metrics.find((m) => m.id === `${key}-used-${host}`)

function Gauge({
  radius,
  color,
  fraction,
  start,
}: {
  radius: number
  color: string
  /** null when the value is unknown — draws the track only. */
  fraction: number | null
  start: number
}) {
  const thickness = 0.44
  const hot = fraction !== null && fraction > 0.9

  const geometry = useMemo(
    () => new THREE.RingGeometry(radius, radius + thickness, 72, 1, start, SWEEP),
    [radius, start],
  )
  const fill = useMemo(
    () =>
      fraction === null
        ? null
        : new THREE.RingGeometry(
            radius,
            radius + thickness,
            Math.max(4, Math.round(72 * fraction)),
            1,
            start,
            SWEEP * fraction,
          ),
    [radius, fraction, start],
  )

  return (
    <group rotation={[-Math.PI / 2, 0, 0]}>
      {/* The empty track is always drawn, so an unknown value still reads as a
          gauge with nothing in it rather than as an absence. */}
      <mesh geometry={geometry}>
        <meshBasicMaterial
          color={P.star4}
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      {fill && (
        <mesh geometry={fill}>
          {/* Normal blending, not additive: added over a bright corona, oxide red
              comes out salmon, and "past 90%" has to read as alarm. */}
          <meshBasicMaterial
            color={hot ? P.forbid : color}
            transparent
            opacity={0.96}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  )
}

export function Vitals({ metrics }: { metrics: MetricInfo[] | null }) {
  const shell = shellById('a06')

  return (
    <group>
      {HOSTS.map((host) => {
        const at = orbitPoint(shell.radius, host.starAngle, shell.inclination)
        const base = STAR_RADIUS[host.id]

        return (
          <group key={host.id} position={[at.x, at.y + 0.05, at.z]}>
            {TRACKS.map((track) => {
              const metric = metrics ? metricFor(metrics, track.key, host.id) : undefined
              const fraction =
                metric && metric.max ? Math.min(1, metric.value / metric.max) : null
              return (
                <Gauge
                  key={track.key}
                  radius={base + track.gap}
                  color={track.color}
                  fraction={fraction}
                  start={GAP_TOWARDS[host.id] ?? 45 * DEG}
                />
              )
            })}
          </group>
        )
      })}
    </group>
  )
}
