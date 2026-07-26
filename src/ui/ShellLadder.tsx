/*
 * The shell ladder — a scale, not a menu.
 *
 * Rungs are ordered outermost to innermost, and each carries a dot sized by its
 * shell's real orbital radius and coloured by its temperature. So the control
 * teaches the two encodings the drawing uses (distance and colour) simply by
 * being looked at, and "inward means closer to metal" needs no caption.
 */

import { SHELLS } from '../data/system'
import { useAtlas } from '../store/atlas'
import { MapKey } from './MapKey'

const OUTER = SHELLS[0].radius

export function ShellLadder() {
  const activeShell = useAtlas((s) => s.activeShell)
  const phase = useAtlas((s) => s.phase)
  const setShell = useAtlas((s) => s.setShell)

  return (
    <div className="ladder">
      <nav aria-label="Shells, outermost to innermost">
        <p className="legend ladder-head">Distance from metal</p>
        {SHELLS.map((shell) => {
          // Radius maps to dot size, floored so the innermost is still visible.
          const size = 0.32 + (shell.radius / OUTER) * 0.68
          return (
            <button
              key={shell.id}
              className="rung"
              data-temp={shell.temp}
              aria-current={phase === 'atlas' && shell.id === activeShell}
              onClick={() => setShell(shell.id)}
            >
              <span
                className="orb"
                aria-hidden="true"
                style={{ width: `${size}rem`, height: `${size}rem` }}
              />
              <span className="code">{shell.code}</span>
              <span className="name">{shell.name}</span>
              <span className="gist">{shell.gist}</span>
            </button>
          )
        })}
      </nav>
      <MapKey />
    </div>
  )
}
