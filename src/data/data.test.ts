import { describe, expect, it } from 'vitest'
import { angleOf, COMPONENTS } from './components'
import { hostById } from './system'
import { TRAVERSALS } from './traversals'

describe('components', () => {
  // Rings circle the whole system, so they belong to no sector.
  const placed = COMPONENTS.flatMap((c) =>
    c.host && c.kind !== 'ring' ? [{ component: c, host: c.host }] : [],
  )

  it('has components placed on a host', () => {
    expect(placed.length).toBeGreaterThan(0)
  })

  it.each(placed)('$component.id sits inside the sector of $host', ({ component, host }) => {
    const [start, end] = hostById(host).sector
    // Sectors may wrap past 360, so measure from the start of the sector.
    const fromStart = (((angleOf(component) - start) % 360) + 360) % 360
    expect(fromStart).toBeLessThanOrEqual(end - start)
  })
})

describe('traversals', () => {
  const ids = new Set(COMPONENTS.map((c) => c.id))

  it.each(TRAVERSALS)('$id only visits components that exist', ({ hops }) => {
    expect(hops.length).toBeGreaterThan(0)
    expect(hops.map((h) => h.component).filter((id) => !ids.has(id))).toEqual([])
  })
})
