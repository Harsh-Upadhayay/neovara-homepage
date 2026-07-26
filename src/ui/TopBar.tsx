/*
 * Identity, provenance, and what is running.
 *
 * The badge says where the numbers came from. It reads SNAPSHOT while the data
 * is bundled at build time and LIVE once the in-cluster API is answering, and
 * the page is not allowed to imply the second while doing the first.
 *
 * The inventory strip is deliberately counts-only: totals disclose scale, which
 * is the interesting part, without naming a single namespace or workload.
 */

import { api, apiMode } from '../api/client'
import { useResource } from '../api/useResource'

function Inventory() {
  const inv = useResource(() => api.inventory())

  if (inv.status === 'loading') return <span className="state-msg">reading…</span>
  if (inv.status === 'error') {
    // A failed rollup costs one strip, never the page.
    return (
      <span className="state-msg err" role="status">
        inventory unavailable
      </span>
    )
  }

  const { pods, namespaces, services, ingressRoutes, applications } = inv.data
  const podsDegraded = pods.ready < pods.total

  return (
    <span className="inventory" aria-label="Cluster inventory">
      <b className={podsDegraded ? 'warn' : undefined}>
        {pods.ready}/{pods.total}
      </b>{' '}
      pods
      <i />
      <b>{namespaces}</b> namespaces
      <i />
      <b>{services}</b> services
      <i />
      <b>{ingressRoutes}</b> routes
      <i />
      <b className={applications.synced < applications.total ? 'warn' : undefined}>
        {applications.synced}/{applications.total}
      </b>{' '}
      synced
    </span>
  )
}

export function TopBar() {
  const cluster = useResource(() => api.cluster())

  return (
    <header className="topbar">
      <p className="mark">
        Neovara <span>Atlas</span>
      </p>

      <Inventory />

      <span className="spacer" />

      {/* This page is a claim about work that exists. The link is how the claim
          gets checked. */}
      <a
        className="stamp legend repo"
        href="https://github.com/Harsh-Upadhayay/neovara-homepage"
        target="_blank"
        rel="noreferrer"
      >
        Source
      </a>

      {cluster.status === 'ready' && (
        <span className="stamp legend">
          verified <b>{cluster.data.lastVerified}</b>
        </span>
      )}
      <span className="badge">{apiMode === 'http' ? 'live' : 'snapshot'}</span>
    </header>
  )
}
