# Neovara Atlas

An interactive atlas of this repository's Kubernetes platform, built to be hosted at
`neovara.uk`. It exists for two jobs at once: revising the concepts behind the cluster, and
showing the work to someone who has never seen it.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production bundle into dist/
npm run typecheck
```

## The idea

Every cluster diagram hits the same conflict: traffic flows edge → pod → disk, but containment
goes host → VM → pod. Draw one and you lose the other. An orrery draws both, using the two
things a circle gives away for free:

- **Radius is distance from physical matter.** The centre is metal; each shell outward is built
  on the one inside it. Reading inward is reading the path of a request.
- **Angle is which machine.** The left sky is `pve-dell`, the right sky `pve-asrock`. A body's
  position states its host with no arrow at all.

The centre is a binary, which is not decoration: two stars with nothing else to stabilise them
is precisely why a two-node Proxmox quorum is fragile. The third host, when it lands, is a third
star.

Seven shells, outermost to innermost: `A00 Edge`, `A01 Ingress`, `A02 Cluster`, `A03 Workload`,
`A04 Volumes`, `A05 Guests`, `A06 Metal`.

## Rules the code enforces

These are the invariants worth knowing before changing anything:

- **The camera azimuth is fixed** (`scene/CameraRig.tsx`). Left means Dell and right means
  ASRock; a freely orbiting camera would silently destroy the page's main claim. Distance and
  tilt change, the bearing does not.
- **A cluster-scoped object is a ring, never a body.** A `Service` or an `IngressRoute` is a
  record in etcd with no location, so it is drawn as the whole orbit. Giving it a dot on one
  machine would be the most misleading thing this drawing could do.
- **Angles are derived, not authored.** `data/components.ts` spreads each shell's bodies across
  their host's sector from the `host` field, so a component cannot end up in the wrong sky.
- **Two colours are rationed.** `--comet` only ever means a request in flight; `--forbid` only
  ever means the off-limits internal NVMe (ADR-0022). If everything glows, nothing reads as
  alive.
- **Colour encodes depth as temperature**, warm at the core to ice at the edge, so a body's
  colour tells you its shell before you read the label.

## Why the labels are DOM

Nothing is drawn as text in WebGL. Every label is a real `<button>` positioned over its body
each frame by `scene/Projector.tsx`. That buys crisp text at any DPI, a working tab order and
accessible name, and text the browser can find, select and translate — and it means the scene
needs no raycasting at all, so there is no per-frame pointer intersection cost.

`ui/A11yIndex.tsx` additionally renders the entire system as a visually-hidden nested list, so
nothing here is reachable only by looking at it. Shells are hash-routable (`#a01`), arrow keys
move between them, and `prefers-reduced-motion` stops the camera easing and the narration
auto-advancing.

## Live figures

Host load is drawn on the hosts: three gauge arcs ring each star for CPU, RAM and disk,
innermost out, with the 90° gap aimed at the other star so the two sets never tangle. Past 90%
an arc turns oxide red — the same colour as the off-limits NVMe, used for the same reason. The
Dell disk sits at 94%, which is the most important number about this cluster and should be
visible without reading a word.

Exact values live in the sheet when you select a host. A missing metric draws the empty track and
no fill, because with Prometheus at `replicas: 0` "unknown" is the honest reading and a dial
resting at zero because nothing is scraping is worse than no dial at all.

The top bar carries the inventory rollup — pods, namespaces, services, routes, synced
Applications. Counts only: totals disclose scale without naming a single workload, which is what
lets the same strip serve the public page.

## Data

The page never imports a fixture directly. `api/client.ts` exposes four read-only resources —
`cluster`, `nodes`, `services`, `metrics` — behind a swappable transport:

| `VITE_API_MODE` | Transport | Source |
| --- | --- | --- |
| `mock` (default) | `api/transport/mock.ts` | Seeded snapshot in `api/mock/*.json` |
| `http` | `api/transport/http.ts` | `VITE_API_BASE` |

The full contract for the live service — resources, redaction, caching, error shapes and the
Kubernetes permissions it needs — is specified in **[docs/api-spec.md](./docs/api-spec.md)**. It
is written to be implementable without reading the front-end.

The mock transport is deliberately async and can be told to be slow or to fail
(`VITE_API_LATENCY`, `VITE_API_FAILURE_RATE`), so the loading and error states are built and
exercised now rather than discovered the day a real API lands in the cluster. Pointing the page
at a live read-only endpoint later is an env var and a deploy, not a refactor — and the topbar
badge flips from `SNAPSHOT` to `LIVE` on its own, because a page describing infrastructure has
to say out loud where its numbers came from.

Values in the snapshot are copied from `terraform/terraform.tfvars`, the Ansible role templates,
and the `k8s/` manifests. Anything not readable from the repository is left off rather than
guessed. Notably: every Longhorn volume shows **one** data copy, because that is what ADR-0051
decided — drawing a tidy pair of replicas would have been the most flattering lie available.

The tailnet domain, tunnel identifiers and any credential are deliberately absent. Private LAN
addresses (`192.168.1.x`) are included because the addressing is part of what the page teaches
and RFC1918 space reveals nothing; remove them from `api/mock/nodes.json` if you would rather
they were not public.

## Coverage

`A01 Ingress` is documented end to end — full write-ups, the real config excerpts, and the
gotcha for each component. Other shells carry accurate one-line descriptions and will say so
rather than implying even depth. Concept text lives in `data/concepts.ts`; the `depth` field is
what the inspector uses to admit where it is thin.

## Layout

```
src/
├── api/          typed client, swappable transport, seeded snapshot
├── data/         the single source of truth
│   ├── system.ts       shells, hosts, sectors, orbital maths
│   ├── components.ts   every body, with derived angles
│   ├── concepts.ts     the revision layer
│   └── traversals.ts   request paths, hop by hop
├── scene/        WebGL: orbits, bodies, sky, comet, camera, projector
├── store/        discrete state only — per-frame values never touch it
├── styles/       tokens (theme.css) and overlay surfaces (ui.css)
└── ui/           the document: ladder, key, inspector, HUD, labels
```

Anything that changes every frame is interpolated inside `useFrame` against a target and never
written back to the store, because a store write per frame would re-render the whole overlay
sixty times a second to move some text a few pixels.

## Deploying

Not wired up yet. The intended shape, consistent with the rest of this repository: build to a
container image pinned **by digest** (see the mutable-tag trap in `docs/concepts/Kubernetes
Concepts.md`), serve the static output from an unprivileged nginx, route it with an
`IngressRoute` through the same Traefik → Cloudflare Tunnel path the atlas describes, and let
Argo CD own the Application. The site describing the cluster then ships the same way everything
else in the cluster does.
