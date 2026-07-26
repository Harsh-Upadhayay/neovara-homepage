/*
 * The numbers, read through the API client.
 *
 * Loading and error states are rendered rather than hidden, because the same
 * component will one day be pointed at a cluster that is sometimes unreachable
 * — and "the panel is blank" is not an acceptable way to say so.
 *
 * A bar past 100% turns oxide red instead of clamping. The CPU row is meant to
 * be over: overcommitting threads is deliberate, overcommitting RAM is not, and
 * the readout should show the difference rather than smooth it away.
 */

import { api } from '../api/client'
import { useResource } from '../api/useResource'
import type { MetricInfo } from '../api/types'

const fmt = (m: MetricInfo) => {
  if (m.unit === 'MiB' && m.max) return `${Math.round(m.value / 1024)}`
  return String(m.value)
}

const unitOf = (m: MetricInfo) => {
  if (m.unit === 'MiB' && m.max) return `of ${Math.round(m.max / 1024)} GiB`
  if (m.max) return `of ${m.max} ${m.unit}`
  return m.unit
}

function Stat({ metric }: { metric: MetricInfo }) {
  const ratio = metric.max ? metric.value / metric.max : null
  const over = ratio !== null && ratio > 1

  return (
    <div className="stat">
      <span className="legend">{metric.label}</span>
      <span className="v">
        {fmt(metric)}
        <small>{unitOf(metric)}</small>
      </span>
      {ratio !== null && (
        <span className={over ? 'bar over' : 'bar'} aria-hidden="true">
          <i style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </span>
      )}
    </div>
  )
}

export function Readout({ ids }: { ids: string[] }) {
  const metrics = useResource(() => api.metrics())

  if (metrics.status === 'loading') {
    return <p className="state-msg">Reading snapshot…</p>
  }
  if (metrics.status === 'error') {
    return (
      <p className="state-msg err" role="status">
        Metrics unavailable — {metrics.error}
      </p>
    )
  }

  const chosen = ids
    .map((id) => metrics.data.find((m) => m.id === id))
    .filter((m): m is MetricInfo => Boolean(m))

  return (
    <div className="readout">
      {chosen.map((m) => (
        <Stat key={m.id} metric={m} />
      ))}
    </div>
  )
}
