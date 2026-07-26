/*
 * The failure record.
 *
 * Five real incidents, written up blameless from `docs/incidents/`. They are on
 * this page for the same reason they are in the repository: a platform nobody has
 * broken is a platform nobody has operated, and the interesting engineering is in
 * the root causes, not the uptime.
 *
 * Every entry keeps `status` honest. "Resolved, preventive work open" is the true
 * state of most of these, and rounding that up to "Resolved" would be the easiest
 * lie on the page.
 */

export type Severity = 'SEV-3' | 'SEV-4'

export interface Incident {
  id: string
  title: string
  date: string
  severity: Severity
  duration: string
  status: string
  systems: string[]
  /** What happened, in two or three sentences. */
  summary: string
  /** The mechanism. This is the part worth reading twice. */
  rootCause: string
  /** The transferable lesson, stated as a rule rather than a story. */
  lesson: string
  /** Concept ids this incident is evidence for. */
  concepts?: string[]
}

export const INCIDENTS: Incident[] = [
  {
    id: 'INC-2026-001',
    title: 'Longhorn kept a stale view of a mount that arrived too late',
    date: '2026-07-24',
    severity: 'SEV-3',
    duration: '~9 min, inside a planned migration window',
    status: 'Resolved; preventive automation open',
    systems: ['Immich', 'Longhorn v1.12.0', 'k3s-worker-3'],
    summary:
      'On the final step of the Immich migration, the server could not mount its 350 GiB library volume. The engine binary was present on disk, but Longhorn refused to start the volume engine with ENOENT and the volume went into a fault loop.',
    rootCause:
      'The Longhorn filesystem was mounted at /var/lib/longhorn *after* k3s and Longhorn were already running. The instance-manager pod had already taken a bind-mounted view of the engine-binary directory as it existed before the mount, so when the engine image later wrote the binary onto the newly mounted filesystem, the running pod was still looking at the pre-mount directory. Two processes, same path, different filesystems.',
    lesson:
      'A container’s mount namespace is a snapshot taken at start. Mounting the real filesystem must happen before anything that bind-mounts it — which is why the k3s unit is now ordered after the mount, not merely alongside it.',
    concepts: ['csi', 'longhorn'],
  },
  {
    id: 'INC-2026-002',
    title: 'Stale snapshot tickets kept volumes attached to a node being retired',
    date: '2026-07-24',
    severity: 'SEV-4',
    duration: 'Inside the planned worker-evacuation window',
    status: 'Resolved; preventive follow-up open',
    systems: ['Longhorn v1.12.0', 'Immich PostgreSQL', 'Nextcloud'],
    summary:
      'While evacuating a worker, Longhorn moved all ten replicas off it, yet two volumes stayed attached even though their workloads were already stopped. The remaining attachment requests came from Longhorn’s own snapshot controller.',
    rootCause:
      'Longhorn records every reason to keep a volume attached as a separate ticket on its VolumeAttachment resource. Stopping an application removes the workload ticket and nothing else. Two internal Snapshot resources had finished purging their data but were stuck terminating on a longhorn.io finalizer, so their snapshot-controller tickets outlived the work and held the engines open.',
    lesson:
      'Replica count, engine placement, attachment intent, Kubernetes VolumeAttachments and orphan state are five independent safety conditions. A node-deletion gate has to check all five, because satisfying one says nothing about the others.',
    concepts: ['longhorn', 'pvc-chain'],
  },
  {
    id: 'INC-2026-003',
    title: 'A Longhorn rebuild starved single-node etcd into restarting seven times',
    date: '2026-07-24 → 25',
    severity: 'SEV-3',
    duration: 'Two intermittent windows, then accepted maintenance outages',
    status: 'Resolved; recurrence mitigated; preventive actions open',
    systems: ['k3s control plane', 'embedded etcd', 'Longhorn', 'pve-dell'],
    summary:
      'Rebuilding Immich’s ~292 GiB library onto worker-1 wrote about 36 MiB/s to its virtual data disk. etcd’s linearizable reads and lease updates stretched to 5–13 seconds, the controller manager lost leader election, and systemd restarted the single control plane seven times.',
    rootCause:
      'k3s-server-1 and k3s-worker-1 are separate VMs, but their disks are logical volumes in the same thin pool on the same physical USB SSD. The rebuild’s sustained write stream destroyed the tail latency etcd depends on. Losing the controller-manager lease is fatal to the k3s process, so it exited — and each restart reopened and defragmented etcd on the same saturated device.',
    lesson:
      'A VM boundary is not a storage failure domain or a performance domain. If two guests share one physical device, they share its worst-case latency — and rebuild traffic is production bulk I/O that has to be rate-limited like any other.',
    concepts: ['usb-ssd-ceiling', 'embedded-etcd', 'longhorn'],
  },
  {
    id: 'INC-2026-004',
    title: 'Argo CD’s repo-server was OOM-killed by its own recovery burst',
    date: '2026-07-25',
    severity: 'SEV-3',
    duration: '~14 min',
    status: 'Resolved; alerting still open (#53)',
    systems: ['Argo CD', 'Helm applications', 'Loki'],
    summary:
      'Restarting the Argo CD application controller after storage maintenance made it reconcile several large Helm applications at once. The repository server blew through its 256 MiB limit, was OOM-killed repeatedly, and manifest generation timed out — leaving Loki absent and several Applications Unknown while the already-running workloads carried on.',
    rootCause:
      'Rendering Loki, Alloy, kube-prometheus-stack and Immich close together produced a transient working set larger than the container limit. Kubernetes killed the process, in-flight gRPC manifest calls surfaced as timeouts and connection-refused, and the restart reproduced the same workload.',
    lesson:
      'Size a GitOps controller for its recovery burst, not its steady state — reconciling everything at once is a normal event, not an edge case. Request went to 128 MiB and the limit to 1 GiB.',
    concepts: ['app-of-apps'],
  },
  {
    id: 'INC-2026-005',
    title: 'Prometheus filled its volume and panicked replaying its WAL',
    date: '2026-07-25',
    severity: 'SEV-3',
    duration: '~11 min',
    status: 'Resolved; Prometheus intentionally stopped pending #49',
    systems: ['Prometheus', 'kube-prometheus-stack', 'Longhorn'],
    summary:
      'Prometheus would not come back after storage maintenance. Its 10 GiB Longhorn volume was full, so WAL replay could not preallocate a chunk and panicked with ENOSPC. The PVC was expanded online to 20 GiB and it recovered on its own.',
    rootCause:
      'Retention was set to 15 days against a volume sized at 10 GiB. Time-series data plus WAL consumed the filesystem, and repeated interrupted starts also left memory-mapped head chunks out of sequence. Given space, Prometheus’s own recovery path discarded the inconsistent chunks and replayed the WAL.',
    lesson:
      'Retention is a time objective, not a storage bound. A stateful service also needs restart headroom on top of its steady-state footprint — the moment it needs the most disk is the moment it is recovering.',
    concepts: ['prometheus-pull', 'pvc-chain'],
  },
]

export const incidentById = (id: string) => INCIDENTS.find((i) => i.id === id)

export const incidentsForConcept = (conceptId: string) =>
  INCIDENTS.filter((i) => i.concepts?.includes(conceptId))
