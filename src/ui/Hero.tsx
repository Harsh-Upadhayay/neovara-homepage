/*
 * The hero has five seconds to do three things: say what this is, teach the one
 * rule that makes the drawing readable, and offer a way in.
 *
 * So the subheading explains the metaphor outright rather than being clever about
 * it. Someone who has never touched Kubernetes should still understand "centre is
 * hardware, outward is abstraction, left and right are the two machines" before
 * they click anything.
 */

import { useAtlas } from '../store/atlas'
import { Readout } from './Readout'

export function Hero() {
  const enterAtlas = useAtlas((s) => s.enterAtlas)
  const startTraversal = useAtlas((s) => s.startTraversal)

  return (
    <section className="hero" aria-labelledby="hero-title">
      <p className="legend">Neovara · a self-built Kubernetes platform</p>
      <h1 className="display" id="hero-title">
        Two machines, seven shells, and <em>one request all the way down</em>
      </h1>
      <p className="sub">
        My homelab cluster, drawn as the system it is: the centre is physical hardware, every shell
        outward one more layer of abstraction, and the left and right skies are the two machines.
      </p>

      <div className="keys">
        <button className="btn primary" onClick={() => startTraversal()}>
          Follow a request
        </button>
        <button className="btn" onClick={() => enterAtlas()}>
          Explore the system
        </button>
      </div>

      <div className="figures">
        <Readout ids={['pool-dell', 'argo-apps']} />
      </div>
    </section>
  )
}
