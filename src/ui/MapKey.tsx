/*
 * The key to the map.
 *
 * A visitor who has never seen this cluster has to be able to decode the drawing
 * without being told. Five shapes, one sentence each, and the two rules that are
 * doing the real work: left sky versus right sky, and why a Service is a ring
 * rather than a dot.
 *
 * Open by default on a first visit, because a legend nobody opens is a legend
 * nobody has.
 */

export function MapKey() {
  return (
    <details className="key" open>
      <summary className="legend">Reading the map</summary>
      <dl>
        <dt>
          <span className="swatch star" aria-hidden="true" />
          Star
        </dt>
        <dd>A physical host. Everything else is lit by one.</dd>

        <dt>
          <span className="swatch planet" aria-hidden="true" />
          Planet
        </dt>
        <dd>A virtual machine. Its lit side faces its host.</dd>

        <dt>
          <span className="swatch body" aria-hidden="true" />
          Body
        </dt>
        <dd>A running process. Colour shows which shell it is on.</dd>

        <dt>
          <span className="swatch ring" aria-hidden="true" />
          Ring
        </dt>
        <dd>A cluster-scoped object. It is the whole orbit because it has no location.</dd>

        <dt>
          <span className="swatch shield" aria-hidden="true" />
          Shield
        </dt>
        <dd>A NetworkPolicy, wrapped around what it restricts.</dd>

        <dt>
          <span className="swatch gauge" aria-hidden="true" />
          Arcs on a star
        </dt>
        <dd>That host&rsquo;s CPU, RAM and disk, innermost out. Red past 90%.</dd>

        <dt>
          <span className="swatch comet" aria-hidden="true" />
          Comet
        </dt>
        <dd>A request in flight. Nothing else uses this colour.</dd>

        <dt>
          <span className="swatch forbid" aria-hidden="true" />
          Excluded
        </dt>
        <dd>The internal NVMe. Off-limits by decision, not by accident.</dd>
      </dl>
      <p className="legend" style={{ marginTop: '0.7rem', lineHeight: 1.5, letterSpacing: '0.06em' }}>
        Left sky is pve-dell. Right sky is pve-asrock.
      </p>
    </details>
  )
}
