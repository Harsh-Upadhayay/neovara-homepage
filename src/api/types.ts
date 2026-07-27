/*
 * The shape of the atlas data feed.
 *
 * These types are the contract between the page and whatever is serving it.
 * Today that is a seeded snapshot bundled into the build; later it will be a
 * read-only API running in the cluster. Nothing in `src/scene` or `src/ui` is
 * allowed to know which — that is the entire point of putting a transport
 * behind this.
 */

export interface HypervisorInfo {
  cluster: string
  members: number
  plannedMembers: number
  /** What actually happens when a member is lost, stated plainly. */
  quorumNote: string
}

export interface ClusterInfo {
  name: string
  distribution: string
  datastore: string
  cni: string
  ingress: string
  publicEntry: string
  privateEntry: string
  secretsEncryption: boolean
  hypervisor: HypervisorInfo
  /** ISO date. Every number on the page is only as true as this. */
  lastVerified: string
  /** Where the numbers came from, so a stale page is self-incriminating. */
  source: 'repository-snapshot' | 'live-api'
}

export interface NodeInfo {
  name: string
  role: 'control-plane' | 'worker'
  host: string
  address: string
  vcpu: number
  memoryMiB: number
  osDiskGB: number
  osDatastore: string
  dataDiskGB: number | null
  dataDatastore: string | null
  taints: string[]
  notes?: string
}

export interface PortMapping {
  name: string
  port: number
  /** A string here is a *named* container port, resolved against the pod spec. */
  targetPort: number | string
}

export interface ServiceInfo {
  namespace: string
  name: string
  type: 'ClusterIP' | 'LoadBalancer' | 'NodePort'
  ports: PortMapping[]
  /**
   * The hostname convention carries the exposure: `app.neovara.uk` is public
   * through the tunnel, `app.in.neovara.uk` resolves only on the tailnet.
   */
  host?: string
  exposure: 'public-tunnel' | 'tailnet-only' | 'in-cluster-only'
}

export interface MetricInfo {
  id: string
  label: string
  value: number
  /** Present when the metric is a ratio worth showing as a bar. */
  max?: number
  unit: string
  /** What the metric is about — used to group the readout. */
  of: 'pve-dell' | 'pve-asrock' | 'cluster'
  note?: string
}

/** A rollup of what is running, for the top-bar strip. */
export interface CountPair {
  total: number
  ready: number
}

export interface InventoryInfo {
  namespaces: number
  pods: CountPair & { pending: number; failed: number }
  services: number
  ingressRoutes: number
  persistentVolumeClaims: CountPair
  applications: { total: number; synced: number; healthy: number }
}

export interface AtlasApi {
  cluster(): Promise<ClusterInfo>
  nodes(): Promise<NodeInfo[]>
  services(): Promise<ServiceInfo[]>
  metrics(): Promise<MetricInfo[]>
  inventory(): Promise<InventoryInfo>
}

/** Every resource the API exposes, as a path. Keep in sync with the transports. */
export const ENDPOINTS = {
  cluster: '/api/cluster',
  nodes: '/api/nodes',
  services: '/api/services',
  metrics: '/api/metrics',
  inventory: '/api/inventory',
} as const

export type EndpointPath = (typeof ENDPOINTS)[keyof typeof ENDPOINTS]
