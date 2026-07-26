/*
 * Every body in the system.
 *
 * `kind` decides how a thing is drawn, and the distinction is load-bearing:
 *
 *   star       a physical host. Emits its own light; everything else is lit by it.
 *   planet     a virtual machine.
 *   body       a process running on one of those machines.
 *   ring       a cluster-scoped API object. Drawn as the ENTIRE orbit, never as
 *              a body on it, because a Service or an IngressRoute is a record in
 *              etcd and has no location. You cannot ssh into one.
 *   shield     a NetworkPolicy, drawn as a containment field around what it
 *              constrains.
 *   ringlet    a physical disk, drawn as an accretion ring around its star.
 *   forbidden  the internal NVMe. A dark body inside a red exclusion ring, and
 *              the only thing on the page allowed that colour.
 *   beacon     off-cluster, in interstellar space. Somebody else's machine.
 *
 * ANGLE is derived, not authored: bodies are spread across their host's sector
 * in array order. So the left sky is pve-dell and the right sky is pve-asrock,
 * automatically, and adding a component cannot put it on the wrong host.
 *
 * Numbers are copied from terraform/terraform.tfvars, the Ansible role
 * templates, and the k8s/ manifests. Anything not readable from the repo is left
 * off rather than guessed.
 */

import type { HostId, ShellId, Vec3 } from './system'
import { angleInSector, hostById, orbitPoint, shellById } from './system'

export type BodyKind =
  | 'star'
  | 'planet'
  | 'body'
  | 'ring'
  | 'shield'
  | 'ringlet'
  | 'forbidden'
  | 'beacon'

export interface Meta {
  k: string
  v: string
}

export interface Component {
  id: string
  label: string
  kind: BodyKind
  shell: ShellId
  /** null = cluster-scoped or off-cluster: belongs to no machine. */
  host: HostId | null
  /** One sentence: what this provides that nothing else does. */
  provides: string
  conceptId?: string
  meta?: Meta[]
  /**
   * Whether this is actually running right now. Prometheus is deliberately at
   * replicas: 0 — drawing it as live would be the map lying about the cluster,
   * and the reason it is stopped is one of the more interesting things here.
   */
  status?: 'running' | 'stopped'
  /** Relative size multiplier, for the few bodies that are not uniform. */
  scale?: number
  /** For shields: the body being enclosed. For ringlets: the star orbited. */
  around?: string
}

export const COMPONENTS: Component[] = [
  /* ---- A00 EDGE — interstellar -------------------------------------- */
  {
    id: 'browser',
    label: 'Client browser',
    kind: 'beacon',
    shell: 'a00',
    host: null,
    provides: 'Where a request starts. Anywhere on the public internet.',
    conceptId: 'hostname-convention',
  },
  {
    id: 'cf-dns',
    label: 'Cloudflare DNS',
    kind: 'beacon',
    shell: 'a00',
    host: null,
    provides: 'Answers the public hostname with Cloudflare’s edge — never my home IP.',
    conceptId: 'cloudflare-tunnel',
  },
  {
    id: 'cf-edge',
    label: 'Cloudflare edge',
    kind: 'beacon',
    shell: 'a00',
    host: null,
    provides: 'Terminates public TLS, then hands the request down a tunnel that is already open.',
    conceptId: 'cloudflare-tunnel',
  },
  {
    id: 'ts-coord',
    label: 'Tailscale coordination',
    kind: 'beacon',
    shell: 'a00',
    host: null,
    provides: 'Introduces tailnet peers to each other. Key exchange only — it never carries traffic.',
    conceptId: 'tailscale-two-mechanisms',
  },

  /* ---- A01 INGRESS --------------------------------------------------- */
  {
    id: 'cloudflared',
    label: 'cloudflared',
    kind: 'body',
    shell: 'a01',
    host: 'dell',
    provides: 'Dials out to Cloudflare and holds the connection open, so nothing has to dial in.',
    conceptId: 'cloudflare-tunnel',
    meta: [
      { k: 'namespace', v: 'cloudflare' },
      { k: 'image', v: 'cloudflare/cloudflared:2026.6.1' },
      { k: 'replicas', v: '1' },
      { k: 'metrics', v: ':2000' },
    ],
  },
  {
    id: 'netpol-cloudflared',
    label: 'NetworkPolicy · egress',
    kind: 'shield',
    shell: 'a01',
    host: 'dell',
    around: 'cloudflared',
    provides: 'Cuts the public-facing pod down to Traefik, DNS, and Cloudflare’s edge. Nothing else.',
    conceptId: 'cloudflared-netpol',
    meta: [
      { k: 'name', v: 'cloudflared-restrict-egress' },
      { k: 'policyTypes', v: 'Egress' },
      { k: 'allowed', v: 'DNS 53 · traefik 8000 · edge 7844/443' },
    ],
  },
  {
    id: 'traefik',
    label: 'Traefik',
    kind: 'body',
    shell: 'a01',
    host: 'dell',
    provides: 'Reads the HTTP Host header and picks an app — the one job an L4 door cannot do.',
    conceptId: 'traefik-clusterip',
    meta: [
      { k: 'namespace', v: 'traefik' },
      { k: 'replicas', v: '1' },
      { k: 'entrypoint web', v: ':8000' },
      { k: 'entrypoint traefik', v: ':9000 (admin only)' },
      { k: 'providers', v: 'kubernetesCRD + kubernetesIngress' },
    ],
  },
  {
    id: 'cert-manager',
    label: 'cert-manager',
    kind: 'body',
    shell: 'a01',
    host: 'dell',
    provides: 'Gets real certificates by DNS-01 for services that never touch the public internet.',
    conceptId: 'cert-manager-dns01',
    meta: [
      { k: 'namespace', v: 'cert-manager' },
      { k: 'solver', v: 'DNS-01 via Cloudflare' },
      { k: 'why not HTTP-01', v: 'internal hosts have no public route to validate' },
    ],
  },
  {
    id: 'ts-operator',
    label: 'Tailscale Operator',
    kind: 'body',
    shell: 'a01',
    host: 'asrock',
    provides: 'Turns `loadBalancerClass: tailscale` into a real tailnet address for a Service.',
    conceptId: 'tailscale-two-mechanisms',
    meta: [
      { k: 'namespace', v: 'tailscale' },
      { k: 'mechanism', v: 'in-cluster · distinct from host tailscaled' },
    ],
  },
  {
    id: 'ts-apiproxy',
    label: 'API server proxy',
    kind: 'body',
    shell: 'a01',
    host: 'asrock',
    provides: 'Lets kubectl reach the API over the tailnet without exposing 6443 anywhere.',
    conceptId: 'tailscale-two-mechanisms',
  },
  {
    id: 'traefik-svc',
    label: 'Service · traefik · ClusterIP',
    kind: 'ring',
    shell: 'a01',
    host: null,
    provides: 'One virtual IP in front of Traefik. Deliberately not a LoadBalancer.',
    conceptId: 'port-vs-targetport',
    meta: [
      { k: 'type', v: 'ClusterIP' },
      { k: 'port', v: '80' },
      { k: 'targetPort', v: '8000' },
      { k: 'dialled as', v: 'http://traefik.traefik.svc.cluster.local:80' },
    ],
  },
  {
    id: 'ingressroutes',
    label: 'IngressRoute · one per app',
    kind: 'ring',
    shell: 'a01',
    host: null,
    provides: 'The Host-to-Service routing table, as Traefik’s own CRD rather than Ingress.',
    conceptId: 'ingressroute',
    meta: [
      { k: 'apiVersion', v: 'traefik.io/v1alpha1' },
      { k: 'match', v: 'Host(`…`), with path priority where two rules overlap' },
      { k: 'not', v: 'Gateway API — deferred, and a config change if adopted' },
    ],
  },

  /* ---- A02 CLUSTER --------------------------------------------------- */
  {
    id: 'kube-apiserver',
    label: 'kube-apiserver',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    scale: 1.35,
    provides: 'The only thing that writes to etcd. Every other component is a client of this.',
    conceptId: 'control-plane-taint',
  },
  {
    id: 'etcd',
    label: 'etcd · embedded',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    scale: 1.35,
    provides: 'The cluster’s entire state, encrypted at rest, snapshotted hourly.',
    conceptId: 'embedded-etcd',
    meta: [
      { k: 'cluster-init', v: 'true' },
      { k: 'secrets-encryption', v: 'true' },
      { k: 'snapshot', v: '0 * * * * · retain 24' },
      { k: 'members', v: '1 — HA needs 3, not 2' },
    ],
  },
  {
    id: 'coredns',
    label: 'CoreDNS',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    provides: 'Resolves a Service name to its ClusterIP. An A record — an address, never a port.',
    conceptId: 'coredns',
  },
  {
    id: 'kubelet-w1',
    label: 'kubelet',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    provides: 'Runs what the API server says should run here, and reports back what actually is.',
    conceptId: 'kubelet',
  },
  {
    id: 'flannel-w1',
    label: 'Flannel',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    provides: 'Gives every pod an IP and tunnels pod-to-pod across hosts over VXLAN.',
    conceptId: 'flannel',
  },
  {
    id: 'kube-proxy-w1',
    label: 'kube-proxy',
    kind: 'body',
    shell: 'a02',
    host: 'dell',
    provides: 'Programs kernel rules that rewrite a ClusterIP packet to one real pod IP.',
    conceptId: 'kube-proxy',
  },
  {
    id: 'kubelet-w3',
    label: 'kubelet',
    kind: 'body',
    shell: 'a02',
    host: 'asrock',
    provides: 'Runs what the API server says should run here, and reports back what actually is.',
    conceptId: 'kubelet',
  },
  {
    id: 'flannel-w3',
    label: 'Flannel',
    kind: 'body',
    shell: 'a02',
    host: 'asrock',
    provides: 'Gives every pod an IP and tunnels pod-to-pod across hosts over VXLAN.',
    conceptId: 'flannel',
  },
  {
    id: 'kube-proxy-w3',
    label: 'kube-proxy',
    kind: 'body',
    shell: 'a02',
    host: 'asrock',
    provides: 'Programs kernel rules that rewrite a ClusterIP packet to one real pod IP.',
    conceptId: 'kube-proxy',
  },
  {
    id: 'endpointslice',
    label: 'EndpointSlice · ready pod IPs',
    kind: 'ring',
    shell: 'a02',
    host: null,
    provides: 'The live roster of pods passing readiness. Everything routing-related reads this.',
    conceptId: 'endpointslice',
  },

  /* ---- A03 WORKLOAD -------------------------------------------------- */
  {
    id: 'immich',
    label: 'Immich',
    kind: 'body',
    shell: 'a03',
    host: 'dell',
    scale: 1.2,
    provides: 'Photos. The migration that drove the whole storage layout.',
    conceptId: 'immich-migration',
    meta: [
      { k: 'namespace', v: 'immich' },
      { k: 'reached at', v: 'immich.in.neovara.uk — tailnet only' },
    ],
  },
  {
    id: 'audiobookshelf',
    label: 'Audiobookshelf',
    kind: 'body',
    shell: 'a03',
    host: 'dell',
    provides: 'Audiobooks. The first app migrated off the old box, and public.',
    conceptId: 'port-vs-targetport',
    meta: [{ k: 'reached at', v: 'audiobookshelf.neovara.uk — public' }],
  },
  {
    id: 'argocd',
    label: 'Argo CD',
    kind: 'body',
    shell: 'a03',
    host: 'dell',
    scale: 1.2,
    provides: 'Reconciles the cluster against this git repository — including itself.',
    conceptId: 'app-of-apps',
  },
  {
    id: 'alloy',
    label: 'Alloy · DaemonSet',
    kind: 'body',
    shell: 'a03',
    host: 'dell',
    provides: 'One log shipper per host, because logs are a per-node file problem.',
    conceptId: 'daemonset-vs-deployment',
  },
  {
    id: 'nextcloud',
    label: 'Nextcloud',
    kind: 'body',
    shell: 'a03',
    host: 'asrock',
    scale: 1.2,
    provides: 'Files. Single-writer storage, so it does not horizontally scale.',
    conceptId: 'single-writer',
    meta: [{ k: 'reached at', v: 'nextcloud.neovara.uk — public' }],
  },
  {
    id: 'whoami',
    label: 'whoami · Rollout',
    kind: 'body',
    shell: 'a03',
    host: 'asrock',
    provides: 'The blue/green example. Small enough to break on purpose.',
    conceptId: 'argo-rollouts',
  },
  {
    id: 'prometheus',
    label: 'Prometheus',
    kind: 'body',
    shell: 'a03',
    host: 'asrock',
    status: 'stopped',
    provides:
      'Pulls metrics on a schedule — and is deliberately scaled to zero right now.',
    conceptId: 'prometheus-pull',
    meta: [
      { k: 'replicas', v: '0 — intentional, pending issue #49' },
      { k: 'retention', v: '15d' },
      { k: 'volume', v: '20 GiB, expanded online after INC-2026-005' },
    ],
  },
  {
    id: 'loki',
    label: 'Loki',
    kind: 'body',
    shell: 'a03',
    host: 'asrock',
    provides: 'Indexes log labels, not log text. That single choice is the whole design.',
    conceptId: 'loki-labels',
  },
  {
    id: 'argo-apps',
    label: 'Application · app-of-apps',
    kind: 'ring',
    shell: 'a03',
    host: null,
    provides: 'One root Application whose children are every other Application.',
    conceptId: 'app-of-apps',
    meta: [
      { k: 'declared', v: '1 root + 16 children' },
      { k: 'bootstrapped', v: 'once with Helm, then self-managing' },
      { k: 'untracked', v: 'runtime Secrets, deliberately' },
    ],
  },

  /* ---- A04 VOLUMES --------------------------------------------------- */
  {
    id: 'lh-mgr-w1',
    label: 'longhorn-manager',
    kind: 'body',
    shell: 'a04',
    host: 'dell',
    provides: 'Owns this host’s data disk, places replicas on it, rebuilds them when one dies.',
    conceptId: 'longhorn',
  },
  {
    id: 'csi-w1',
    label: 'CSI node plugin',
    kind: 'body',
    shell: 'a04',
    host: 'dell',
    provides: 'Attaches and mounts the volume into the pod’s mount namespace.',
    conceptId: 'csi',
  },
  // One data copy per volume, on the host running the workload — ADR-0051.
  // Drawing a second replica here would be the most flattering lie on the page.
  {
    id: 'rep-immich',
    label: 'immich volume · 1 copy',
    kind: 'body',
    shell: 'a04',
    host: 'dell',
    provides: 'The only copy of the photo library. Losing this host loses it.',
    conceptId: 'single-copy-default',
    meta: [{ k: 'numberOfReplicas', v: '1' }],
  },
  {
    id: 'rep-abs',
    label: 'audiobookshelf volume · 1 copy',
    kind: 'body',
    shell: 'a04',
    host: 'dell',
    provides: 'One copy, on the same external USB SSD as everything else Dell-side.',
    conceptId: 'single-copy-default',
    meta: [{ k: 'numberOfReplicas', v: '1' }],
  },
  {
    id: 'lh-mgr-w3',
    label: 'longhorn-manager',
    kind: 'body',
    shell: 'a04',
    host: 'asrock',
    provides: 'Owns this host’s data disk, places replicas on it, rebuilds them when one dies.',
    conceptId: 'longhorn',
  },
  {
    id: 'csi-w3',
    label: 'CSI node plugin',
    kind: 'body',
    shell: 'a04',
    host: 'asrock',
    provides: 'Attaches and mounts the volume into the pod’s mount namespace.',
    conceptId: 'csi',
  },
  {
    id: 'rep-nc',
    label: 'nextcloud volume · 1 copy',
    kind: 'body',
    shell: 'a04',
    host: 'asrock',
    provides: 'One copy, on the ASRock HDD datastore.',
    conceptId: 'single-copy-default',
    meta: [{ k: 'numberOfReplicas', v: '1' }],
  },
  {
    id: 'rep-obs',
    label: 'observability volume · 1 copy',
    kind: 'body',
    shell: 'a04',
    host: 'asrock',
    provides: 'Prometheus and Loki data. The first volume to fill its disk — INC-2026-005.',
    conceptId: 'single-copy-default',
    meta: [{ k: 'numberOfReplicas', v: '1' }],
  },
  {
    id: 'pvc-chain',
    label: 'PVC → PV → StorageClass',
    kind: 'ring',
    shell: 'a04',
    host: null,
    provides: 'The claim, the volume that satisfies it, and the rule that made it appear.',
    conceptId: 'pvc-chain',
  },

  /* ---- A05 GUESTS — the virtual machines ----------------------------- */
  {
    id: 'k3s-server-1',
    label: 'k3s-server-1',
    kind: 'planet',
    shell: 'a05',
    host: 'dell',
    scale: 0.95,
    provides: 'The control plane. Tainted, so no application will ever schedule here.',
    conceptId: 'control-plane-taint',
    meta: [
      { k: 'vCPU / RAM', v: '4 · 6 GiB' },
      { k: 'OS disk', v: '60 GB · local-lvm' },
      { k: 'address', v: '192.168.1.21' },
      { k: 'taint', v: 'node-role.kubernetes.io/control-plane:NoSchedule' },
    ],
  },
  {
    id: 'k3s-worker-1',
    label: 'k3s-worker-1',
    kind: 'planet',
    shell: 'a05',
    host: 'dell',
    scale: 1.25,
    provides: 'The larger worker. Its data disk shares one physical device with everything else.',
    conceptId: 'worker-parity',
    meta: [
      { k: 'vCPU / RAM', v: '12 · 18 GiB' },
      { k: 'OS disk', v: '60 GB · local-lvm' },
      { k: 'data disk', v: '650 GB · local-lvm · scsi1' },
      { k: 'address', v: '192.168.1.22' },
    ],
  },
  {
    id: 'k3s-worker-3',
    label: 'k3s-worker-3',
    kind: 'planet',
    shell: 'a05',
    host: 'asrock',
    scale: 1.1,
    provides: 'The ASRock worker, with the largest data disk in the system.',
    conceptId: 'worker-parity',
    meta: [
      { k: 'vCPU / RAM', v: '6 · 12 GiB' },
      { k: 'OS disk', v: '40 GB · local-lvm' },
      { k: 'data disk', v: '1300 GB · longhorn-hdd · scsi1' },
      { k: 'address', v: '192.168.1.24' },
    ],
  },

  /* ---- A06 METAL — the binary ---------------------------------------- */
  {
    id: 'pve-dell',
    label: 'pve-dell',
    kind: 'star',
    shell: 'a06',
    host: 'dell',
    scale: 1.3,
    provides: 'A laptop running the control plane and the larger worker.',
    conceptId: 'ram-never-overcommitted',
    meta: [
      { k: 'threads', v: '14' },
      { k: 'RAM', v: '30 GiB — 24 committed, never overcommitted' },
      { k: 'vCPU committed', v: '16 on 14 threads — mild, deliberate' },
    ],
  },
  {
    id: 'sda',
    label: 'sda · external USB SSD',
    kind: 'ringlet',
    shell: 'a06',
    host: 'dell',
    around: 'pve-dell',
    provides: 'The only working storage on the laptop. Everything Dell-side lives here.',
    conceptId: 'usb-ssd-ceiling',
    meta: [
      { k: 'size', v: '1 TB · 816 GiB thin pool' },
      { k: 'datastore', v: 'local-lvm' },
      { k: 'carries', v: 'server OS · worker-1 OS · worker-1 650 GB data disk' },
    ],
  },
  {
    id: 'nvme0n1',
    label: 'nvme0n1 — off-limits',
    kind: 'forbidden',
    shell: 'a06',
    host: 'dell',
    provides: 'Windows and personal data. Not a pool, not a PV, not spare capacity.',
    conceptId: 'nvme-exclusion',
    meta: [
      { k: 'decision', v: 'ADR-0022' },
      { k: 'status', v: 'hard constraint — capacity grows by adding hosts' },
    ],
  },
  {
    id: 'pve-asrock',
    label: 'pve-asrock',
    kind: 'star',
    shell: 'a06',
    host: 'asrock',
    provides: 'A mini-ITX board whose NIC works only because of an unsigned driver patch.',
    conceptId: 'i219v-patch',
    meta: [
      { k: 'kernel', v: '7.0.2-6-pve — held' },
      { k: 'NIC', v: 'Intel I219-V · patched e1000e' },
      { k: 'rule', v: 'no kernel upgrade without a rebuilt, tested module' },
    ],
  },
  {
    id: 'lh-hdd',
    label: 'longhorn-hdd · physical HDD',
    kind: 'ringlet',
    shell: 'a06',
    host: 'asrock',
    around: 'pve-asrock',
    provides: 'A separate spinning datastore, so worker-3’s data never lands on its SSD.',
    conceptId: 'asrock-hdd',
    meta: [
      { k: 'data disk', v: '1300 GB · scsi1' },
      { k: 'cache', v: 'none' },
      { k: 'backup / replicate', v: 'off' },
    ],
  },
  {
    id: 'pmxcfs',
    label: 'Proxmox cluster · neovara',
    kind: 'ring',
    shell: 'a06',
    host: null,
    provides: 'One cluster, one API token, two members — and a quorum that needs both.',
    conceptId: 'proxmox-quorum',
    meta: [
      { k: 'members', v: '2 of a planned 3' },
      { k: 'on quorum loss', v: 'pmxcfs goes read-only; running guests continue' },
      { k: 'QDevice', v: 'not added — deliberate' },
    ],
  },
]

/* --- derived ------------------------------------------------------------ */

export const componentById = (id: string): Component => {
  const found = COMPONENTS.find((c) => c.id === id)
  if (!found) throw new Error(`unknown component: ${id}`)
  return found
}

export const componentsInShell = (id: ShellId) => COMPONENTS.filter((c) => c.shell === id)

/**
 * Angles are computed once, by grouping each shell's bodies by host. This is why
 * a component cannot end up on the wrong side of the sky: its sector comes from
 * its `host` field, not from a hand-tuned number someone forgot to update.
 */
const ANGLES = new Map<string, number>()
{
  const FULL: [number, number] = [0, 360]
  for (const shell of new Set(COMPONENTS.map((c) => c.shell))) {
    const inShell = COMPONENTS.filter((c) => c.shell === shell)
    const groups = new Map<string, Component[]>()
    for (const c of inShell) {
      const key = c.host ?? 'none'
      const list = groups.get(key) ?? []
      list.push(c)
      groups.set(key, list)
    }
    for (const [key, list] of groups) {
      // Shields and ringlets inherit the angle of what they surround, and rings
      // have no angle at all — so neither takes up a slot in the spread.
      const placed = list.filter((c) => c.kind !== 'ring' && !c.around)
      const sector = key === 'none' ? FULL : hostById(key as HostId).sector
      placed.forEach((c, i) => {
        // A star sits at its host's own angle rather than being spread.
        const angle =
          c.kind === 'star'
            ? hostById(key as HostId).starAngle
            : angleInSector(sector, i, placed.length)
        ANGLES.set(c.id, angle)
      })
      for (const c of list) {
        if (c.around) ANGLES.set(c.id, ANGLES.get(c.around) ?? 0)
        // A ring has no position, but its LABEL needs one. Park it on the near
        // side of the orbit, which projects to the bottom of the screen.
        if (c.kind === 'ring') ANGLES.set(c.id, 90)
      }
    }
  }
}

export const angleOf = (c: Component): number => ANGLES.get(c.id) ?? 0

export const positionOf = (c: Component): Vec3 => {
  const shell = shellById(c.shell)
  // The forbidden body sits just outside its star rather than on the shell, so
  // it reads as attached to that machine and excluded from the system at once.
  const radius = c.kind === 'forbidden' ? shell.radius + 7 : shell.radius
  return orbitPoint(radius, angleOf(c), shell.inclination)
}

/** `A01/H1·2` — shell, host, and slot. */
export const designatorOf = (c: Component): string => {
  const shell = shellById(c.shell)
  const host = c.host ? hostById(c.host).code : c.kind === 'ring' ? 'ALL' : 'EXT'
  const slot = Math.round(angleOf(c))
  return c.kind === 'ring' ? `${shell.code}/${host}` : `${shell.code}/${host}·${slot}°`
}
