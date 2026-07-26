/*
 * A visually-hidden index of the entire lattice.
 *
 * The projected labels only exist for the layer you are on, which is right for
 * the visual design and wrong as the only way in. This gives assistive tech and
 * keyboard users the whole map as a plain nested list, with every entry able to
 * select its component — so nothing in the atlas is reachable only by looking
 * at it.
 */

import { COMPONENTS, designatorOf } from '../data/components'
import { SHELLS } from '../data/system'
import { useAtlas } from '../store/atlas'

export function A11yIndex() {
  const select = useAtlas((s) => s.select)

  return (
    <nav className="visually-hidden" aria-label="All cluster components by shell">
      <h2>Full component index</h2>
      {SHELLS.map((shell) => (
        <section key={shell.id}>
          <h3>
            {shell.code} {shell.name} — {shell.gist}
          </h3>
          <ul>
            {COMPONENTS.filter((c) => c.shell === shell.id).map((c) => (
              <li key={c.id}>
                <button onClick={() => select(c.id)}>
                  {designatorOf(c)} {c.label} — {c.provides}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </nav>
  )
}
