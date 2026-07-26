/*
 * The inspector.
 *
 * Always populated. With nothing selected it explains the shell you are looking
 * at; with something selected it explains that thing and the concept behind it;
 * and an incident chip takes the panel over entirely, because a postmortem is not
 * a footnote to a component.
 *
 * During a traversal it follows the comet, so the heading always names whatever
 * the narration is currently talking about.
 */

import { useEffect, useRef } from 'react'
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
          // button, and the difference should be obvious before clicking.
          <button className="chip inc" key={i} onClick={() => openIncident(i)}>
            {i} ↗
          </button>
        ))}
      </div>
    </div>
  )
}

function ConceptBody({ id }: { id: string }) {
  const concept = conceptById(id)
  const openConcept = useAtlas((s) => s.openConcept)
  if (!concept) return null

  return (
    <>
      <div className="section">
        <h3>Why it is this way</h3>
        {concept.body ? (
          <div className="prose">
            {concept.body.map((p, i) => (
              <p key={i}>
                <Inline text={p} />
              </p>
            ))}
          </div>
        ) : (
          <p className="prose">
            <Inline text={concept.oneLine} />
          </p>
        )}
      </div>

      {concept.gotcha && (
        <p className="gotcha">
          <span className="legend">The part that bites</span>
          <Inline text={concept.gotcha} />
        </p>
      )}

      {concept.config && (
        <figure className="snippet">
          <figcaption className="path">{concept.config.path}</figcaption>
          <pre>
            <code>{concept.config.code}</code>
          </pre>
        </figure>
      )}

      <Chips adr={concept.adr} incidents={concept.incidents} />

      {concept.seeAlso && concept.seeAlso.length > 0 && (
        <div className="section">
          <h3>Connects to</h3>
          <div className="chips">
            {concept.seeAlso.map((other) => {
              const c = conceptById(other)
              if (!c) return null
              return (
                <button className="chip" key={other} onClick={() => openConcept(other)}>
                  {c.name}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}

function IncidentPanel({ id }: { id: string }) {
  const incident = incidentById(id)
  const openIncident = useAtlas((s) => s.openIncident)
  const openConcept = useAtlas((s) => s.openConcept)
  if (!incident) return null

  return (
    <>
      <div className="insp-head">
        <div className="row">
          <span className="desig inc-id">{incident.id}</span>
          <span className="kind-tag">{incident.severity}</span>
          <button
            className="btn icon insp-close"
            onClick={() => openIncident(null)}
            aria-label="Close the incident report"
          >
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

      <div className="section">
        <h3>What happened</h3>
        <p className="prose">{incident.summary}</p>
      </div>

      <div className="section">
        <h3>Root cause</h3>
        <p className="prose">{incident.rootCause}</p>
      </div>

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
    </>
  )
}

export function Inspector() {
  const concept = useAtlas((s) => s.concept)
  const incident = useAtlas((s) => s.incident)
  const activeShell = useAtlas((s) => s.activeShell)
  const traversalId = useAtlas((s) => s.traversalId)
  const select = useAtlas((s) => s.select)
  const shown = useAtlas(focusedComponentId)

  const component = shown ? componentById(shown) : null
  const shell = shellById(activeShell)

  // New content, new reading position. Without this you land halfway down a
  // panel you have not read, which is disorienting during a traversal where the
  // content changes under you every few seconds.
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 })
  }, [shown, concept, incident, activeShell])

  const label = incident
    ? `Incident ${incident}`
    : component
      ? `Detail: ${component.label}`
      : `Shell: ${shell.name}`

  return (
    <aside className="inspector" aria-label={label} ref={panel}>
      {incident ? (
        <IncidentPanel id={incident} />
      ) : component ? (
        <>
          <div className="insp-head">
            <div className="row">
              <span className="desig">{designatorOf(component)}</span>
              <span className="kind-tag">{component.kind}</span>
              {component.status === 'stopped' && <span className="kind-tag stopped">stopped</span>}
              {!traversalId && (
                <button
                  className="btn icon insp-close"
                  onClick={() => select(null)}
                  aria-label="Close detail and show the shell"
                >
                  Close
                </button>
              )}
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

          {concept && <ConceptBody id={concept} />}
        </>
      ) : (
        <>
          <div className="insp-head">
            <div className="row">
              <span className="desig">{shell.code}</span>
              <span className="kind-tag">shell</span>
            </div>
            <h2>{shell.name}</h2>
          </div>
          <p className="provides">
            <Inline text={shell.brief} />
          </p>
          {!concept && <p className="state-msg">Select any body to open it.</p>}
          {concept && <ConceptBody id={concept} />}
        </>
      )}
    </aside>
  )
}
