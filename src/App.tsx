import { Suspense, lazy } from 'react'
import { useAtlas } from './store/atlas'
import { A11yIndex } from './ui/A11yIndex'
import { ShellLadder } from './ui/ShellLadder'
import { Hero } from './ui/Hero'
import { Hud } from './ui/Hud'
import { Inspector } from './ui/Inspector'
import { LabelLayer } from './ui/LabelLayer'
import { TopBar } from './ui/TopBar'
import { useNavigation } from './ui/useNavigation'

// three + fiber + drei are the bulk of the bundle. The document shell, the
// rail, and the first paint of the hero copy do not need to wait for WebGL.
const Scene = lazy(() => import('./scene/Scene').then((m) => ({ default: m.Scene })))

export default function App() {
  useNavigation()
  const phase = useAtlas((s) => s.phase)

  return (
    <>
      <a className="skip" href="#layer-index">
        Skip the 3D view — go to the text index
      </a>

      <Suspense fallback={null}>
        <Scene />
      </Suspense>
      {phase === 'hero' && <div className="scrim" aria-hidden="true" />}
      <LabelLayer />

      <div className="shell">
        <TopBar />

        <div className={phase === 'hero' ? 'band no-inspector' : 'band'}>
          <ShellLadder />
          {phase === 'hero' ? <Hero /> : <div aria-hidden="true" />}
          {phase === 'atlas' && <Inspector />}
        </div>

        <Hud />
      </div>

      <div id="layer-index">
        <A11yIndex />
      </div>
    </>
  )
}
