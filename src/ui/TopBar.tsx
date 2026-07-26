/*
 * Identity, provenance, and the honesty badge.
 *
 * The badge says where the numbers came from. Right now it reads SNAPSHOT
 * because the data is bundled at build time; when the read-only API lands in the
 * cluster it will read LIVE, and until then the page is not allowed to imply it.
 */

import { api, apiMode } from '../api/client'
import { useResource } from '../api/useResource'

export function TopBar() {
  const cluster = useResource(() => api.cluster())

  return (
    <header className="topbar">
      <p className="mark">
        Neovara <span>Atlas</span>
      </p>

      {cluster.status === 'ready' && (
        <>
          <span className="stamp legend">
            {cluster.data.distribution} · <b>{cluster.data.cni}</b>
          </span>
          <span className="stamp legend">
            hypervisor <b>{cluster.data.hypervisor.members}</b> of{' '}
            <b>{cluster.data.hypervisor.plannedMembers}</b>
          </span>
        </>
      )}
      {cluster.status === 'error' && (
        <span className="state-msg err">cluster metadata unavailable</span>
      )}

      <span className="spacer" />

      {/* This page is a claim about work that exists. The link is how the claim
          gets checked. */}
      <a
        className="stamp legend repo"
        href="https://github.com/Harsh-Upadhayay/homelab-k8s"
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
