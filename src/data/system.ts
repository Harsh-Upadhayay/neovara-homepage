/*
 * The Neovara System.
 *
 * Every homelab diagram hits the same conflict: traffic flows edge -> pod ->
 * disk, but containment goes host -> VM -> pod. Draw one and you lose the other.
 * An orrery draws both at once, using the two things a circle gives you for
 * free:
 *
 *   RADIUS = how far from physical matter. The centre is metal, because that is
 *     the only part of this that actually exists; each shell outward is built on
 *     the one inside it. Read inward and you are reading the request's journey.
 *
 *   ANGLE = which machine. The left sky belongs to pve-dell, the right sky to
 *     pve-asrock. A body's position tells you its host with no arrow at all.
 *
 * And the centre is a binary, which is not a flourish: two stars with nothing
 * else to stabilise them is exactly why a two-node Proxmox quorum is fragile.
 * The third host, when it lands, is a third star.
 */

export type ShellId = 'a00' | 'a01' | 'a02' | 'a03' | 'a04' | 'a05' | 'a06'

export type HostId = 'dell' | 'asrock'

export interface Shell {
  id: ShellId
  /** Catalogue prefix, e.g. `A01`. */
  code: string
  name: string
  /** One line for the shell list. What lives at this distance? */
  gist: string
  /** Two or three sentences, shown on arrival. */
  brief: string
  radius: number
  /** Orbits are not coplanar, the same way a real system's are not. Degrees. */
  inclination: number
  /** Which temperature token this shell's bodies take. */
  temp: 'core' | 'warm' | 'solar' | 'temperate' | 'cool' | 'ice'
}

export interface Host {
  id: HostId
  code: string
  name: string
  note: string
  /** Angular sector this host owns, in degrees, may wrap past 360. */
  sector: [number, number]
  /** Where its star sits on the metal shell. */
  starAngle: number
}

/* --- geometry ----------------------------------------------------------- */

export const DEG = Math.PI / 180

export const SHELLS: Shell[] = [
  {
    id: 'a00',
    code: 'A00',
    name: 'Edge',
    gist: 'Off-cluster. None of it is mine.',
    brief:
      'The only shell I do not own. Cloudflare answers the DNS query and terminates TLS; Tailscale’s coordination server introduces peers to each other. Both are load-bearing, and both are somebody else’s uptime.',
    radius: 100,
    inclination: 0,
    temp: 'ice',
  },
  {
    id: 'a01',
    code: 'A01',
    name: 'Ingress',
    gist: 'The front doors — and the fence around one of them.',
    brief:
      'No port is open on the router. Traffic arrives because cloudflared dialled out and held the connection open, then hands it to Traefik — a plain ClusterIP Service — which does the one job an L4 door cannot: read the Host header and pick an app.',
    radius: 82,
    inclination: 2,
    temp: 'cool',
  },
  {
    id: 'a02',
    code: 'A02',
    name: 'Cluster',
    gist: 'The machinery that makes names and virtual IPs work.',
    brief:
      'Embedded etcd rather than SQLite, chosen at a single server node so snapshots, restores and quorum are real things to practise on. Flannel gives every pod an IP, kube-proxy turns Services into kernel rules, CoreDNS turns names into those Services.',
    radius: 65,
    inclination: -2.5,
    temp: 'temperate',
  },
  {
    id: 'a03',
    code: 'A03',
    name: 'Workload',
    gist: 'The reason the rest of it exists.',
    brief:
      'Photos, files and audiobooks — plus the platform’s own workloads, because Argo CD manages Argo CD. The control plane is tainted, so nothing in this shell can ever schedule onto it.',
    radius: 49,
    inclination: 3,
    temp: 'solar',
  },
  {
    id: 'a04',
    code: 'A04',
    name: 'Volumes',
    gist: 'Where a claim stops being a promise.',
    brief:
      'Longhorn turns the workers’ dedicated data disks into block storage. Every volume here holds exactly **one** data copy — redundancy is a per-volume promotion I make deliberately, not a default I inherit. So no volume survives losing the host beneath it, and that is a known position rather than an oversight.',
    radius: 34,
    inclination: -2,
    temp: 'warm',
  },
  {
    id: 'a05',
    code: 'A05',
    name: 'Guests',
    gist: 'Three virtual machines, sized by one rule.',
    brief:
      'One control plane and two workers, provisioned by Terraform. CPU is mildly overcommitted because vCPUs are just schedulable threads; RAM never is, because a host OOM kill against the server VM takes etcd, and etcd takes the cluster.',
    radius: 20,
    inclination: 1.5,
    temp: 'warm',
  },
  {
    id: 'a06',
    code: 'A06',
    name: 'Metal',
    gist: 'Two stars, three disks, and one that is off-limits.',
    brief:
      'A laptop and a mini-ITX board, in one Proxmox cluster. Everything in every shell above depends on an external USB SSD hanging off the laptop, and on an unsigned NIC driver patch pinned to one exact kernel ABI.',
    radius: 9,
    inclination: 0,
    temp: 'core',
  },
]

export const HOSTS: Host[] = [
  {
    id: 'dell',
    code: 'H1',
    name: 'pve-dell',
    note: 'laptop · 14 threads · 30 GiB · external USB SSD',
    sector: [110, 250],
    starAngle: 180,
  },
  {
    id: 'asrock',
    code: 'H2',
    name: 'pve-asrock',
    note: 'mini-ITX · patched I219-V · HDD datastore',
    sector: [290, 430], // wraps through 0/360 — the right sky
    starAngle: 0,
  },
]

export const shellById = (id: ShellId) => SHELLS.find((s) => s.id === id)!
export const shellIndex = (id: ShellId) => SHELLS.findIndex((s) => s.id === id)
export const hostById = (id: HostId) => HOSTS.find((h) => h.id === id)!

export const OUTER_RADIUS = SHELLS[0].radius

/**
 * Spread `n` bodies evenly across a sector, leaving padding at both ends so
 * neighbouring hosts never touch.
 */
export const angleInSector = (sector: [number, number], i: number, n: number): number => {
  const [start, end] = sector
  const span = end - start
  const pad = 0.14
  const t = n <= 1 ? 0.5 : pad + (i / (n - 1)) * (1 - 2 * pad)
  return start + span * t
}

export interface Vec3 {
  x: number
  y: number
  z: number
}

/** A point on an inclined orbit. Inclination tilts the ring about the X axis. */
export const orbitPoint = (radius: number, angleDeg: number, inclinationDeg: number): Vec3 => {
  const a = angleDeg * DEG
  const inc = inclinationDeg * DEG
  const x = Math.cos(a) * radius
  const flat = Math.sin(a) * radius
  return { x, y: -flat * Math.sin(inc), z: flat * Math.cos(inc) }
}
