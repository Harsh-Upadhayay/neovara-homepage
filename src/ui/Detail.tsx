/*
 * What the sheet contains.
 *
 * Laid out in three columns on a wide screen — identity, argument, evidence —
 * because a full-width sheet has horizontal room to spend and vertical room it
 * must not waste. The same content in one column would be twice as tall and hide
 * twice as much of the system.
 *
 * Three modes: an incident takes the whole sheet, a selected body gets the three
 * columns, and with nothing selected the sheet explains the shell you are on.
 */

import { api } from '../api/client'
import { useResource } from '../api/useResource'
import { componentById, designatorOf } from '../data/components'
import { conceptById } from '../data/concepts'
import { incidentById } from '../data/incidents'
import { shellById } from '../data/system'
import { focusedComponentId, useAtlas } from '../store/atlas'
import { Inline } from './Inline'

function Chips({ adr, incidents }: { adr?: string[]; incidents?: string[] }) {
  const openIncident = useAtlas((s) => s.openIncident)
  if (!adr && !incidents) return null

  return (
    <div className="section">
      <h3>On the record</h3>
      <div className="chips">
        {adr?.map((a) => (
          <span className="chip adr" key={a}>
            {a}
          </span>
        ))}
        {incidents?.map((i) => (
          // Incidents are readable; ADRs are references. Only one of these is a
          // button, and the difference should be visible before clicking.
          <button className="chip inc" key={i} onClick={() => openIncident(i)}>
            {i} ↗
          </button>
        ))}
      </div>
    </div>
  )
}

function SeeAlso({ ids }: { ids?: string[] }) {
  const openConcept = useAtlas((s) => s.openConcept)
  if (!ids || ids.length === 0) return null

  return (
    <div className="section">
      <h3>Connects to</h3>
      <div className="chips">
        {ids.map((id) => {
          const c = conceptById(id)
          if (!c) return null
          return (
            <button className="chip" key={id} onClick={() => openConcept(id)}>
              {c.name}
            </button>
          )
        })}
      </div>
    </div>
  )
}

/**
 * The exact numbers behind a star's gauge arcs. Arcs are readable at a glance
 * and imprecise on purpose; this is where the values live.
 */
function HostVitals({ host }: { host: string }) {
  const metrics = useResource(() => api.metrics())
  if (metrics.status === 'loading') return <p className="state-msg">Reading vitals…</p>
  if (metrics.status === 'error') {
    return (
      <p className="state-msg err" role="status">
        Vitals unavailable — {metrics.error}
      </p>
    )
  }

  const rows = ['cpu', 'ram', 'disk']
    .map((k) => metrics.data.find((m) => m.id === `${k}-used-${host}`))
    .filter((m): m is NonNullable<typeof m> => Boolean(m))

  if (rows.length === 0) {
    // Prometheus is at replicas: 0. Say so rather than drawing empty bars.
    return (
      <div className="section">
        <h3>Vitals</h3>
        <p className="state-msg">Not being scraped — Prometheus is stopped.</p>
      </div>
    )
  }

  return (
    <div className="section">
      <h3>Vitals</h3>
      <div className="vitals">
        {rows.map((m) => {
          const pct = m.max ? (m.value / m.max) * 100 : 0
          return (
            <div className="vital" key={m.id}>
              <span className="legend">{m.label}</span>
              <span className="v">{m.value.toFixed(1)}%</span>
              <span className={pct > 90 ? 'bar over' : 'bar'} aria-hidden="true">
                <i style={{ width: `${Math.min(100, pct)}%` }} />
              </span>
              {m.note && <span className="vital-note">{m.note}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function IncidentDetail({ id }: { id: string }) {
  const incident = incidentById(id)
  const openIncident = useAtlas((s) => s.openIncident)
  const openConcept = useAtlas((s) => s.openConcept)
  if (!incident) return null

  return (
    <div className="detail">
      <div className="col">
        <div className="detail-head">
          <div className="row">
            <span className="desig inc-id">{incident.id}</span>
            <span className="kind-tag">{incident.severity}</span>
            <button className="btn icon" onClick={() => openIncident(null)}>
              Back
            </button>
          </div>
          <h2>{incident.title}</h2>
        </div>
        <dl className="kv">
          <dt>date</dt>
          <dd>{incident.date}</dd>
          <dt>duration</dt>
          <dd>{incident.duration}</dd>
          <dt>status</dt>
          <dd>{incident.status}</dd>
          <dt>systems</dt>
          <dd>{incident.systems.join(' · ')}</dd>
        </dl>
      </div>

      <div className="col">
        <div className="section">
          <h3>What happened</h3>
          <p className="prose">{incident.summary}</p>
        </div>
        <div className="section">
          <h3>Root cause</h3>
          <p className="prose">{incident.rootCause}</p>
        </div>
      </div>

      <div className="col">
        <p className="gotcha">
          <span className="legend">The lesson</span>
          {incident.lesson}
        </p>
        {incident.concepts && incident.concepts.length > 0 && (
          <div className="section">
            <h3>Evidence for</h3>
            <div className="chips">
              {incident.concepts.map((c) => {
                const concept = conceptById(c)
                if (!concept) return null
                return (
                  <button className="chip" key={c} onClick={() => openConcept(c)}>
                    {concept.name}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function Detail() {
  const concept = useAtlas((s) => s.concept)
  const incident = useAtlas((s) => s.incident)
  const activeShell = useAtlas((s) => s.activeShell)
  const shown = useAtlas(focusedComponentId)

  if (incident) return <IncidentDetail id={incident} />

  const component = shown ? componentById(shown) : null
  const shell = shellById(activeShell)
  const c = concept ? conceptById(concept) : undefined

  if (!component) {
    return (
      <div className="detail">
        <div className="col">
          <div className="detail-head">
            <div className="row">
              <span className="desig">{shell.code}</span>
              <span className="kind-tag">shell</span>
            </div>
            <h2>{shell.name}</h2>
          </div>
        </div>
        <div className="col">
          <p className="provides">
            <Inline text={shell.brief} />
          </p>
        </div>
        <div className="col">
          {c ? (
            <>
              <Chips adr={c.adr} incidents={c.incidents} />
              <SeeAlso ids={c.seeAlso} />
            </>
          ) : (
            <p className="state-msg">Hover any body for its name. Click to open it.</p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="detail">
      <div className="col">
        <div className="detail-head">
          <div className="row">
            <span className="desig">{designatorOf(component)}</span>
            <span className="kind-tag">{component.kind}</span>
            {component.status === 'stopped' && <span className="kind-tag stopped">stopped</span>}
          </div>
          <h2>{component.label}</h2>
        </div>
        <p className="provides">{component.provides}</p>
        {component.meta && (
          <div className="section">
            <h3>As configured</h3>
            <dl className="kv">
              {component.meta.map((m) => (
                <div key={m.k} style={{ display: 'contents' }}>
                  <dt>{m.k}</dt>
                  <dd>{m.v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>

      <div className="col">
        {c?.body ? (
          <div className="section">
            <h3>Why it is this way</h3>
            <div className="prose">
              {c.body.map((p, i) => (
                <p key={i}>
                  <Inline text={p} />
                </p>
              ))}
            </div>
          </div>
        ) : (
          c && (
            <p className="prose">
              <Inline text={c.oneLine} />
            </p>
          )
        )}
        {c?.gotcha && (
          <p className="gotcha">
            <span className="legend">The part that bites</span>
            <Inline text={c.gotcha} />
          </p>
        )}
      </div>

      <div className="col">
        {component.kind === 'star' && component.host && <HostVitals host={component.host} />}
        {c?.config && (
          <figure className="snippet">
            <figcaption className="path">{c.config.path}</figcaption>
            <pre>
              <code>{c.config.code}</code>
            </pre>
          </figure>
        )}
        <Chips adr={c?.adr} incidents={c?.incidents} />
        <SeeAlso ids={c?.seeAlso} />
      </div>
    </div>
  )
}
