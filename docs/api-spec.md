# Neovara Atlas API — specification

The atlas ships with a bundled snapshot of the cluster. This document specifies the read-only
HTTP service that replaces it, so the page can show what is true now instead of what was true
when it was built.

It is written to be implementable without reference to the front-end: everything the page needs
is below, and anything not below the page does not use.

**Status:** not built. The front-end already speaks this contract through
`src/api/transport/http.ts`; switching over is `VITE_API_MODE=http` plus `VITE_API_BASE`.

---

## 1. Design constraints

These are the constraints that shaped the contract. They matter more than the field names.

**Read-only.** No endpoint mutates anything. The service holds a Kubernetes client with a
`ClusterRole` limited to `get`/`list`/`watch` on the resources below. There is no path by which
a request to this API changes the cluster, which is what makes exposing it at all reasonable.

**Two audiences, one service.** The page is public; the cluster's internals are not. So the
service answers two differently-shaped requests:

- **Public** (`neovara.uk`) — aggregate, non-identifying figures only. Counts, percentages,
  health rollups. Never an address, never a hostname, never a pod name.
- **Tailnet** (`atlas.in.neovara.uk`) — everything, including per-node detail.

The same handler serves both; the difference is a redaction layer applied on the way out, driven
by which entrypoint the request arrived on. Redaction is the default and the tailnet path opts
out of it, so a routing mistake fails closed.

**The page must work when the API is down.** Every response is independently cacheable and the
front-end already renders loading and error states. A failed request degrades one panel, not the
page. The API is an enhancement to a static site, never a dependency of it.

**Cheap to serve.** The cluster it describes has a single-node control plane on a saturated USB
SSD (see INC-2026-003). The service must never hammer the API server: it maintains informers and
serves from cache, and it does not proxy queries through to Prometheus per request.

---

## 2. Transport

| | |
| --- | --- |
| Base path | `/api` |
| Protocol | HTTP/1.1, JSON, UTF-8 |
| Methods | `GET` only. Anything else returns `405`. |
| Auth | None. Access control is network placement, not credentials. |
| CORS | `Access-Control-Allow-Origin: https://neovara.uk` on the public entrypoint; `*` on the tailnet entrypoint. |
| Compression | `gzip` when requested. Responses are small; this is a nicety. |

### Caching

Every response carries `Cache-Control: public, max-age=<n>, stale-while-revalidate=<n*4>` and a
weak `ETag`. Clients should send `If-None-Match`.

| Resource | max-age | Why |
| --- | --- | --- |
| `/api/cluster` | 900 | Changes when the platform changes, i.e. rarely |
| `/api/nodes` | 120 | Sizing is static; status is not |
| `/api/services` | 120 | Changes on deploys |
| `/api/metrics` | 30 | The only genuinely live resource |
| `/api/inventory` | 60 | Counts move with deploys |

### Errors

```json
{ "error": { "code": "upstream_unavailable", "message": "kube API unreachable" } }
```

| Status | `code` | Meaning |
| --- | --- | --- |
| 404 | `not_found` | Unknown path |
| 405 | `method_not_allowed` | Not a GET |
| 503 | `upstream_unavailable` | Kubernetes or Prometheus unreachable |
| 503 | `not_ready` | Informer caches still syncing after start |

A 503 must still return within the timeout budget below. Never hang waiting for an upstream.

### Timing

The whole service answers in **under 200 ms at p99**, because it serves from informer cache. Any
handler that would exceed **2 s** returns `503 upstream_unavailable` with whatever it has rather
than blocking.

---

## 3. Common conventions

- **Dates** are ISO-8601 UTC (`2026-07-27T09:14:00Z`). **Dates without a time** are `YYYY-MM-DD`.
- **Bytes** are always integers of bytes. The page formats them; the API never sends `"18.4 GiB"`.
- **Percentages** are numbers `0`–`100` with at most one decimal, never strings, never `0`–`1`.
- **Unknown** is `null`. It is never `0`, never `-1`, and never an empty string. The page renders
  `null` as "unknown" and that is a meaningful thing to show.
- **Every list is ordered deterministically** — by name unless stated — so a diff of two responses
  is readable.

### The provenance envelope

Every response is wrapped. The page displays `source` in the top bar, and it is not decoration: a
page describing infrastructure must say where its numbers came from.

```json
{
  "meta": {
    "source": "live",
    "generatedAt": "2026-07-27T09:14:00Z",
    "staleSeconds": 0,
    "degraded": []
  },
  "data": { }
}
```

| Field | Type | Notes |
| --- | --- | --- |
| `source` | `"live"` \| `"cached"` \| `"snapshot"` | `cached` means served from informer cache while an upstream is unreachable |
| `generatedAt` | date-time | When the underlying data was read, not when the response was sent |
| `staleSeconds` | integer | Age of the data. `0` when fresh |
| `degraded` | string[] | Names of upstreams that failed, e.g. `["prometheus"]`. Empty when healthy |

`degraded` is how a partial answer stays honest. If Prometheus is down (it is currently at
`replicas: 0`), `/api/metrics` returns its Kubernetes-derived fields, omits the rest, and says so.

---

## 4. Resources

### `GET /api/cluster`

Platform identity and the decisions that define it. Almost entirely static.

```json
{
  "name": "neovara",
  "distribution": "k3s",
  "datastore": "embedded etcd (cluster-init)",
  "cni": "Flannel + kube-proxy, defaults",
  "ingress": "Traefik, ClusterIP only",
  "publicEntry": "Cloudflare Tunnel — zero inbound ports",
  "privateEntry": "Tailscale — host daemon + in-cluster Operator",
  "secretsEncryption": true,
  "kubernetesVersion": "v1.34.1+k3s1",
  "hypervisor": {
    "cluster": "neovara",
    "members": 2,
    "plannedMembers": 3,
    "quorumNote": "Losing either member makes pmxcfs read-only…"
  },
  "lastVerified": "2026-07-27"
}
```

`kubernetesVersion` is the only field the service should read live; the rest may be configuration.

**Public:** returned in full. Nothing here is sensitive.

---

### `GET /api/nodes`

One entry per Kubernetes node, ordered control-plane first then by name.

```json
[
  {
    "name": "k3s-server-1",
    "role": "control-plane",
    "host": "pve-dell",
    "address": "192.168.1.21",
    "vcpu": 4,
    "memoryMiB": 6144,
    "osDiskGB": 60,
    "osDatastore": "local-lvm",
    "dataDiskGB": null,
    "dataDatastore": null,
    "taints": ["node-role.kubernetes.io/control-plane:NoSchedule"],
    "status": "Ready",
    "kubeletVersion": "v1.34.1+k3s1",
    "notes": "Embedded etcd, hourly snapshots retained 24…"
  }
]
```

| Field | Type | Source |
| --- | --- | --- |
| `status` | `"Ready"` \| `"NotReady"` \| `"Unknown"` | Node `Ready` condition |
| `taints` | string[] | `key:effect`, value omitted |
| `vcpu`, `memoryMiB` | integer | Node `status.capacity`, converted |
| `dataDiskGB` | integer \| null | Configuration. `null` for the control plane, which has no data disk |

**Public redaction:** `address` becomes `null`. Everything else is returned — sizing is already
described on the page and in the repository.

---

### `GET /api/services`

Services the atlas draws. **Not every Service in the cluster** — only those with the label
`atlas.neovara.uk/show: "true"`, so adding something to the map is a deliberate act rather than a
side effect of deploying it.

```json
[
  {
    "namespace": "traefik",
    "name": "traefik",
    "type": "ClusterIP",
    "ports": [{ "name": "web", "port": 80, "targetPort": 8000 }],
    "host": null,
    "exposure": "in-cluster-only",
    "readyEndpoints": 1,
    "desiredEndpoints": 1
  }
]
```

| Field | Type | Notes |
| --- | --- | --- |
| `targetPort` | integer \| string | A string is a *named* container port. Send it as-is; the page explains the distinction |
| `host` | string \| null | From the `IngressRoute` `Host(...)` match, if exactly one |
| `exposure` | `"public-tunnel"` \| `"tailnet-only"` \| `"in-cluster-only"` | Derived: a `.in.` host is tailnet-only, any other host is public, no host is in-cluster-only |
| `readyEndpoints` | integer | Addresses in the EndpointSlice passing readiness |

`readyEndpoints: 0` is a valid, meaningful answer — it is exactly the state that produces a 503
from Traefik — and must not be reported as an error.

**Public redaction:** `host` is returned (these hostnames are public DNS already), but any host
under `.in.` is replaced with `"internal"`.

---

### `GET /api/metrics`

The live figures. This is the only resource the page polls.

```json
[
  {
    "id": "ram-dell",
    "label": "RAM committed",
    "value": 24576,
    "max": 30720,
    "unit": "MiB",
    "of": "pve-dell",
    "note": "Never overcommitted…",
    "kind": "ratio",
    "observedAt": "2026-07-27T09:14:00Z"
  }
]
```

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | Stable. The page selects metrics by id, so ids are API surface — do not rename them |
| `value`, `max` | number | `max` omitted when the metric is not a ratio |
| `kind` | `"ratio"` \| `"count"` \| `"gauge"` | Tells the page whether to draw a bar |
| `observedAt` | date-time | Per-metric, because some come from Kubernetes and some from Prometheus |

**Required ids.** The page references these directly and must keep working:

| id | unit | Source |
| --- | --- | --- |
| `ram-dell` | MiB | Sum of guest allocations vs host capacity |
| `vcpu-dell` | threads | Sum of guest vCPU vs host threads. **May exceed `max`** — that is the point |
| `pool-dell` | GiB | Thin-pool provisioned vs size |
| `cpu-used-dell`, `cpu-used-asrock` | percent | Prometheus `node_cpu_seconds_total`, 5-minute rate |
| `ram-used-dell`, `ram-used-asrock` | percent | Prometheus `node_memory_*` |
| `disk-used-dell`, `disk-used-asrock` | percent | Prometheus `node_filesystem_*` on the Longhorn data path |
| `argo-apps` | objects | Count of `Application` resources |
| `hypervisor-members` | nodes | Configuration |
| `volume-copies` | replica | Minimum `numberOfReplicas` across Longhorn volumes |

Anything Prometheus-derived is **omitted entirely** when Prometheus is unavailable, with
`"prometheus"` in `meta.degraded`. It is never sent as `0`. A CPU graph reading zero because the
scraper is down is worse than no graph.

**Public:** returned in full. Percentages and counts identify nothing.

---

### `GET /api/inventory`

A rollup of what is running. New resource — the page does not have this yet.

```json
{
  "namespaces": 14,
  "pods": { "total": 68, "ready": 66, "pending": 1, "failed": 1 },
  "deployments": { "total": 31, "available": 30 },
  "statefulSets": { "total": 6, "available": 6 },
  "daemonSets": { "total": 5, "ready": 5 },
  "services": 42,
  "ingressRoutes": 11,
  "persistentVolumeClaims": { "total": 12, "bound": 12, "pending": 0 },
  "applications": { "total": 17, "synced": 16, "healthy": 15 },
  "byNamespace": [
    { "namespace": "immich", "pods": 6, "ready": 6, "services": 4, "pvcs": 3 }
  ]
}
```

`byNamespace` is ordered by pod count descending, then name. It is capped at **20 entries**; if
there are more, the remainder collapse into a single `{"namespace": "other", …}` row, so the
response size has a bound.

**Public redaction:** `byNamespace` is omitted entirely. Namespace names disclose what is running
and who it belongs to; the totals do not.

---

## 5. Kubernetes permissions

The service account needs no more than this. If an implementation needs more, the contract is
wrong.

```yaml
rules:
  - apiGroups: [""]
    resources: [nodes, namespaces, pods, services, persistentvolumeclaims]
    verbs: [get, list, watch]
  - apiGroups: ["apps"]
    resources: [deployments, statefulsets, daemonsets]
    verbs: [get, list, watch]
  - apiGroups: ["discovery.k8s.io"]
    resources: [endpointslices]
    verbs: [get, list, watch]
  - apiGroups: ["traefik.io"]
    resources: [ingressroutes]
    verbs: [get, list, watch]
  - apiGroups: ["argoproj.io"]
    resources: [applications]
    verbs: [get, list, watch]
  - apiGroups: ["longhorn.io"]
    resources: [volumes]
    verbs: [get, list, watch]
```

Notably absent: `secrets`, and every write verb.

---

## 6. Deployment shape

Consistent with the rest of the platform:

- One `Deployment`, one replica, in namespace `atlas`.
- Image pinned **by digest**, not by tag (see the mutable-tag trap in the homelab-k8s concept
  docs).
- Two `IngressRoute`s onto one `ClusterIP` Service: `atlas.neovara.uk` (public, redacted) and
  `atlas.in.neovara.uk` (tailnet, full). The redaction layer keys off which entrypoint served the
  request.
- Owned by an Argo CD `Application` like everything else.
- A `ServiceMonitor`, so the thing describing the cluster is itself observable.
- Resource requests modest: this is a cache with an HTTP interface. Start at 50m CPU / 64 MiB and
  measure.

**Do not add a Prometheus query per request.** Scrape on a timer into memory and serve from that.
The control plane it is describing cannot afford the extra load, and that is not a hypothetical —
it is INC-2026-003.

---

## 7. Versioning

The base path becomes `/api/v2` if a breaking change is ever needed. Within `/api`:

- Adding a field is not breaking. Clients ignore unknown fields.
- Adding a metric `id` is not breaking.
- Removing or renaming a metric `id` **is** breaking, because the page selects by id.
- Changing a unit is breaking, and is the mistake most likely to go unnoticed — a percentage that
  silently becomes a fraction renders as `0.4%` and looks plausible.
