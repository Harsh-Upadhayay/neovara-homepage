/*
 * The revision layer.
 *
 * Every body in the system points at a concept, and the concept is where the
 * *why* lives. The shape of each entry is deliberate:
 *
 *   oneLine  what it does, in one sentence, no hedging. This is the hover.
 *   body     why it is this way HERE — the argument, not the documentation.
 *   gotcha   the non-obvious thing. Usually the reason a config line looks
 *            wrong, or the failure mode that only appears under load.
 *   config   the real excerpt from this repository, never a generic example.
 *
 * `body` supports two inline marks: **bold** and `code`. Nothing else, because a
 * panel is not a document — the documents are in docs/ and they are cited.
 */

export type ConceptDepth = 'deep' | 'brief'

export interface Concept {
  id: string
  name: string
  oneLine: string
  depth: ConceptDepth
  body?: string[]
  gotcha?: string
  config?: { path: string; code: string }
  adr?: string[]
  incidents?: string[]
  /** Other concept ids. */
  seeAlso?: string[]
}

export const CONCEPTS: Concept[] = [
  /* ===== A00 EDGE ====================================================== */
  {
    id: 'cloudflare-tunnel',
    name: 'Cloudflare Tunnel',
    oneLine: 'The router has no open ports. Traffic gets in because a pod dialled out first.',
    depth: 'deep',
    body: [
      'Every other way of publishing a home service starts by opening something: a port-forward on the router, a `LoadBalancer` claiming a LAN IP, a reverse proxy on a VPS. All of them mean an inbound path exists and your home IP is in public DNS.',
      '`cloudflared` inverts it. The pod makes an **outbound** connection to Cloudflare’s edge and holds it open. Requests arrive as traffic on a connection that already existed, which is why the firewall never had to be touched — and DNS resolves to Cloudflare, so the home IP is never published either.',
      'The cost is a hard dependency on somebody else’s network, and a workload whose entire job is to be reachable from the public internet. Which is exactly why it is the one pod in this cluster wearing a fence.',
    ],
    gotcha:
      'The tunnel is remotely managed, so the hostname-to-service mapping lives in Cloudflare’s dashboard, not in this repository. During the migration window each public hostname is its own tunnel entry — but every entry points at the same Traefik Service, and Traefik does the real routing.',
    adr: ['ADR-0016', 'ADR-0028'],
    seeAlso: ['cloudflared-netpol', 'traefik-clusterip', 'hostname-convention'],
  },
  {
    id: 'hostname-convention',
    name: 'The hostname carries the exposure',
    oneLine:
      '`app.neovara.uk` is public through the tunnel. `app.in.neovara.uk` resolves only on the tailnet.',
    depth: 'deep',
    body: [
      'There is no separate list of which services are public. The name is the list: a first-level hostname goes through the Cloudflare tunnel, and anything under `.in.` is an internal name that only resolves for a tailnet member.',
      'Internal names come from a wildcard CNAME pointing at the Tailscale proxy’s pinned MagicDNS name, so adding a private dashboard needs a hostname and an `IngressRoute` and nothing else — no DNS record to create, no firewall change, no exposure decision that could be made inconsistently.',
      'It is worth noticing what this buys operationally: you can tell what a service is exposed as by reading its URL in a screenshot. Immich lives at `immich.in.neovara.uk`, so the photo library has never been on the public internet at all.',
    ],
    gotcha:
      'The convention only holds because Traefik is the single front door for both paths. If one service ever got its own LoadBalancer, its hostname would stop telling the truth — one more reason Traefik-as-ClusterIP is load-bearing rather than cosmetic.',
    adr: ['ADR-0029', 'ADR-0028'],
    seeAlso: ['traefik-clusterip', 'tailscale-two-mechanisms', 'ingressroute'],
  },

  /* ===== A01 INGRESS =================================================== */
  {
    id: 'cloudflared-netpol',
    name: 'The fence around cloudflared',
    oneLine:
      'A default pod can reach every Service in every namespace. The public-facing one must not.',
    depth: 'deep',
    body: [
      'Kubernetes networking is allow-all until something says otherwise. Cloudflare’s own quickstart leaves it that way, which means the one workload deliberately exposed to the internet can also resolve and connect to every database, dashboard and admin endpoint in the cluster. That is the textbook pivot.',
      'This policy reduces `cloudflared` to three destinations: DNS, Traefik, and Cloudflare’s edge on 7844. Nothing else resolves and nothing else connects.',
      'It also proved something worth knowing: k3s ships a NetworkPolicy controller that enforces this on **plain Flannel**. No Cilium required — which matters, because adopting Cilium here would mean a full cluster rebuild.',
    ],
    gotcha:
      'The egress rule names port **8000**, not 80 — even though cloudflared dials `traefik…:80`. A `namespaceSelector` matches the destination *pod*, and egress is evaluated after kube-proxy has already rewritten ClusterIP:80 to podIP:8000. The port the policy sees on the wire is the targetPort. Write 80 there and the tunnel breaks with no obvious cause.',
    config: {
      path: 'k8s/cloudflared/networkpolicy.yaml',
      code: `egress:
  # DNS — to resolve Traefik's ClusterIP and Cloudflare's edge
  - to: [{ namespaceSelector: {} }]
    ports: [{ protocol: UDP, port: 53 },
            { protocol: TCP, port: 53 }]

  # Traefik — the only in-cluster destination, on the POD port
  - to:
      - namespaceSelector:
          matchLabels:
            kubernetes.io/metadata.name: traefik
    ports: [{ protocol: TCP, port: 8000 }]

  # The tunnel itself. 7844 on BOTH protocols: quic by
  # default, http2 when UDP is blocked or degraded.
  - to: [{ ipBlock: { cidr: 0.0.0.0/0 } }]
    ports: [{ protocol: UDP, port: 7844 },
            { protocol: TCP, port: 7844 },
            { protocol: TCP, port: 443 }]`,
    },
    adr: ['ADR-0017'],
    seeAlso: ['port-vs-targetport', 'kube-proxy', 'flannel'],
  },
  {
    id: 'traefik-clusterip',
    name: 'Traefik as ClusterIP',
    oneLine:
      'An in-cluster reverse proxy reached from inside the cluster needs no external address at all.',
    depth: 'deep',
    body: [
      'Almost every ingress tutorial makes Traefik a `LoadBalancer`, which on bare metal means installing MetalLB to invent one. This cluster has neither, and the reason is one sentence: **cloudflared is already inside the cluster**, so it reaches Traefik over the pod network like any other client.',
      'That removes a whole subsystem — no address pool, no ARP announcements, no router NAT rule, no LAN IP to document or keep in sync. The Service is `ClusterIP`, and nothing outside the cluster can address it directly.',
      'Traefik still earns its place, because it does the job neither an L4 load balancer nor a NodePort can: read the HTTP `Host` header and decide which app a request belongs to. That is why one tunnel serves every hostname instead of one load balancer per app.',
    ],
    gotcha:
      'The admin dashboard is on a third entrypoint (`:9000`) that is deliberately not part of the Service, so it is unreachable through the public path no matter how the tunnel is configured. It is published separately over Tailscale.',
    config: {
      path: 'k8s/traefik/values.yaml',
      code: `service:
  spec:
    type: ClusterIP     # not LoadBalancer. No MetalLB anywhere.

ports:
  web:
    port: 8000          # cloudflared's target, via Service port 80
  traefik:
    port: 9000          # admin only — NOT in the Service above

providers:
  kubernetesCRD:
    enabled: true       # this is what makes IngressRoute work`,
    },
    adr: ['ADR-0013', 'ADR-0012', 'ADR-0027'],
    seeAlso: ['port-vs-targetport', 'ingressroute', 'tailscale-two-mechanisms'],
  },
  {
    id: 'port-vs-targetport',
    name: 'port vs targetPort',
    oneLine: 'Two different numbers for two different hops, and only one of them is enforced.',
    depth: 'deep',
    body: [
      'A request to Traefik crosses three port declarations that are allowed to disagree, and knowing which is authoritative is most of what Service debugging is.',
      '`port: 80` is what the ClusterIP listens on — the number every in-cluster caller dials. `targetPort: 8000` is where kube-proxy rewrites the packet to on the chosen pod, and it **must** match what the process actually binds. `containerPort` in the pod spec is documentation only; nothing enforces it, and traffic reaches whatever the app is really listening on regardless.',
      'CoreDNS resolves the name to the ClusterIP and stops there. An A record carries an address, never a port — the `:80` comes from the caller’s own configuration, appended after the lookup.',
    ],
    gotcha:
      '`targetPort` can be a *name* instead of a number, resolved against the container’s named ports — Audiobookshelf’s Service maps port 80 to `targetPort: http`. That is more robust, and it also means grepping the manifests for a port number will not find it.',
    config: {
      path: 'k8s/apps/homelab/audiobookshelf/service.yaml',
      code: `spec:
  type: ClusterIP
  selector:
    app.kubernetes.io/name: audiobookshelf
  ports:
    - name: http
      port: 80
      targetPort: http    # a NAME, resolved against the pod spec
      protocol: TCP`,
    },
    seeAlso: ['coredns', 'kube-proxy', 'cloudflared-netpol', 'endpointslice'],
  },
  {
    id: 'ingressroute',
    name: 'IngressRoute',
    oneLine: 'Traefik’s own CRD, chosen over Gateway API to avoid learning two things at once.',
    depth: 'deep',
    body: [
      'Routing is expressed as `IngressRoute` objects rather than standard `Ingress` or Gateway API. The reason was scope control, not superiority: Gateway API means a second CRD set and a second mental model, while the rest of the platform was still being learned.',
      'It is a reversible choice. Moving to Gateway API later is a config change and a migration, not a rebuild — unlike the CNI decision, which is the one genuinely one-way door in this design.',
      'Where two rules could match the same request, Traefik resolves it by **path priority**, and that is also the mechanism the blue/green Rollout uses to expose a preview alongside live traffic.',
    ],
    gotcha:
      'A route pointing at a Service whose selector matches no ready pods returns 503 from Traefik, not a DNS failure — so the symptom accuses the proxy while the cause is in readiness. Check the EndpointSlice before touching the route.',
    adr: ['ADR-0014'],
    seeAlso: ['endpointslice', 'argo-rollouts', 'traefik-clusterip', 'hostname-convention'],
  },
  {
    id: 'cert-manager-dns01',
    name: 'cert-manager and DNS-01',
    oneLine:
      'The public path is already TLS-terminated at the edge, so certificates are for the private one.',
    depth: 'deep',
    body: [
      'Requests arriving through the tunnel were encrypted between the browser and Cloudflare, and travel the last hop as plain HTTP inside the cluster. So the interesting certificates here are not for public hosts at all — they are for the internal, Tailscale-only dashboards that no public route ever touches.',
      'That rules out HTTP-01, which proves control by serving a file over a public route these hosts do not have. DNS-01 proves control by writing a TXT record in the zone instead, which works no matter how unreachable the service is.',
      'Scoping cert-manager this narrowly is the point: it is not the TLS story for the platform, it is the TLS story for one class of traffic. Widening it later is additive.',
    ],
    gotcha:
      'DNS-01 needs a Cloudflare API token in the cluster. It is created imperatively and never committed — secrets management with SOPS or ESO is deliberately deferred, so no encrypted secret goes into git either.',
    adr: ['ADR-0015', 'ADR-0003'],
    seeAlso: ['tailscale-two-mechanisms', 'cloudflare-tunnel', 'secrets-deferred'],
  },
  {
    id: 'tailscale-two-mechanisms',
    name: 'Tailscale is two things',
    oneLine:
      'Host-level tailscaled and the in-cluster Operator solve different problems. Conflating them causes real confusion.',
    depth: 'deep',
    body: [
      '**On the hosts**, an Ansible role installs `tailscaled` directly on both Proxmox hypervisors and every k3s node. That is what makes the Proxmox web UI and node SSH reachable from anywhere without exposing them — and it is why `terraform apply` works off-LAN at all, since the provider endpoint is a MagicDNS name.',
      '**In the cluster**, the Tailscale Operator does two unrelated things: it proxies the Kubernetes API so `kubectl` works over the tailnet without publishing 6443, and it implements `loadBalancerClass: tailscale` so an internal dashboard can get its own tailnet address instead of a public route.',
      'Neither is a fallback for the other. The host daemon cannot expose a Service; the Operator cannot get you into a hypervisor whose VM is down. During INC-2026-003 that distinction mattered — the API proxy looked broken when the control plane underneath it was the thing failing.',
    ],
    gotcha:
      'The two SSH key pairs must not be crossed either: Proxmox hosts take `root` with one key, k3s nodes take `harsh` with another. Using the wrong one gives `Permission denied (publickey)`, which is the correct answer rather than a bug.',
    adr: ['ADR-0018', 'ADR-0025', 'ADR-0026', 'ADR-0048'],
    incidents: ['INC-2026-003'],
    seeAlso: ['cert-manager-dns01', 'traefik-clusterip', 'hostname-convention'],
  },

  /* ===== A02 CLUSTER =================================================== */
  {
    id: 'embedded-etcd',
    name: 'Embedded etcd',
    oneLine:
      'Chosen over SQLite at a single node, so snapshot, restore and quorum are real things to practise on.',
    depth: 'deep',
    body: [
      'k3s defaults to SQLite, which works fine and teaches nothing. Setting `cluster-init: true` at a *single* server node boots embedded etcd instead — so there is a real etcd to snapshot, restore, inspect with `etcdctl`, and eventually grow into a three-member quorum, without kubeadm’s install toil.',
      'Two more flags ride along on the same decision. `secrets-encryption: true` means Secrets are actually encrypted at rest rather than base64-encoded, and it is set from cluster-init onward because retrofitting encryption means rewriting every existing Secret. Hourly snapshots with 24 retained cost nothing and make a restore testable today rather than theoretically.',
      'The honest caveat: one member is not high availability. K3s HA needs an odd count, normally three. Two servers would be *worse* than one — a fake quorum that tolerates no loss while doubling the failure surface.',
    ],
    gotcha:
      'etcd is latency-sensitive in a way nothing else here is. It shares a physical USB SSD with a worker’s data disk, and INC-2026-003 is what that costs: a Longhorn rebuild pushed lease updates to 5–13 seconds, the controller manager lost leader election, and the control plane restarted seven times. Snapshots are also local-only — losing the host loses them too.',
    config: {
      path: 'ansible/roles/k3s_server/templates/config.yaml.j2',
      code: `cluster-init: true          # embedded etcd, not SQLite
secrets-encryption: true    # real encryption at rest

node-taint:
  - "{{ k3s_control_plane_taint }}"

disable:                    # we bring our own
  - traefik
  - servicelb

etcd-snapshot-schedule-cron: "0 * * * *"
etcd-snapshot-retention: 24`,
    },
    adr: ['ADR-0008', 'ADR-0009'],
    incidents: ['INC-2026-003'],
    seeAlso: ['control-plane-taint', 'usb-ssd-ceiling', 'proxmox-quorum'],
  },
  {
    id: 'control-plane-taint',
    name: 'The control-plane taint',
    oneLine:
      'Application pods can never schedule on the server node, so a busy workload cannot starve etcd.',
    depth: 'deep',
    body: [
      'The server node carries `node-role.kubernetes.io/control-plane:NoSchedule`, so nothing without a matching toleration lands there. On a three-node homelab it is tempting to reclaim those 4 vCPU and 6 GiB for workloads; the taint exists to make that impossible by accident.',
      'The reasoning is blast radius, not capacity. Everything in the cluster is a client of the API server, and the API server is the only thing that writes to etcd. A workload that starves that node does not degrade one app — it takes the control plane, and with it every controller’s ability to notice or fix anything.',
      'INC-2026-003 is the version of that failure the taint could **not** prevent, which is instructive: the contention arrived through a shared physical disk rather than through the scheduler. A taint fences CPU and memory. It does not fence I/O on a device two VMs happen to share.',
    ],
    gotcha:
      'CoreDNS has no control-plane toleration by default, so cluster DNS runs on a worker. Losing every worker therefore costs name resolution too, even with the API server still up — the control plane being healthy does not mean the cluster is usable.',
    adr: ['ADR-0010'],
    incidents: ['INC-2026-003'],
    seeAlso: ['embedded-etcd', 'coredns', 'ram-never-overcommitted'],
  },
  {
    id: 'coredns',
    name: 'CoreDNS',
    oneLine: 'Resolves a Service name to its ClusterIP. An address, never a port.',
    depth: 'deep',
    body: [
      'CoreDNS is the cluster’s internal phone book, and its contract is narrower than people expect: given `name.namespace.svc.cluster.local`, it returns an A record — one virtual IP. That is all it does.',
      'It knows nothing about ports, nothing about which pods are ready, and nothing about the public internet. The port a caller uses comes from that caller’s own configuration, appended after the lookup. Mapping the virtual IP to a real pod is kube-proxy’s job, further down.',
      'Separating those three responsibilities is what makes them debuggable independently: `nslookup` proves DNS, the ClusterIP proves the Service object exists, and the EndpointSlice proves something is actually behind it.',
    ],
    gotcha:
      'Not every consumer of a Service name goes through CoreDNS. Traefik watches the API and balances straight to pod IPs from the EndpointSlice, skipping both DNS and kube-proxy — so a CoreDNS outage breaks app-to-app traffic while ingress keeps working, which is a genuinely confusing signal to debug.',
    seeAlso: ['port-vs-targetport', 'endpointslice', 'kube-proxy'],
  },
  {
    id: 'kube-proxy',
    name: 'kube-proxy',
    oneLine:
      'Turns each Service into kernel rules that rewrite a virtual IP to one real, ready pod IP.',
    depth: 'deep',
    body: [
      'A ClusterIP is not a process listening anywhere. Nothing binds it. It is an address that exists only as kernel packet-rewriting rules, and kube-proxy is the daemon that writes those rules on every node and keeps them in sync with which pods are ready.',
      'So a packet to a ClusterIP is destination-NAT’d in the kernel to a real pod IP on its targetPort before it leaves the node. There is no proxy hop, no userspace daemon in the data path, and no single component that Service traffic flows through.',
      'Understanding that the rewrite is a kernel rule rather than a service explains the debugging path: if a ClusterIP does not work, the question is whether the rules exist, and whether the EndpointSlice they were built from has any ready addresses in it.',
    ],
    gotcha:
      'This rewrite happens *before* egress NetworkPolicy is evaluated, which is why the cloudflared policy names targetPort 8000 rather than Service port 80. The same connection legitimately has two correct answers to "which port is this", depending on which layer is asking.',
    adr: ['ADR-0011'],
    seeAlso: ['endpointslice', 'port-vs-targetport', 'cloudflared-netpol', 'flannel'],
  },
  {
    id: 'flannel',
    name: 'Flannel, and the one-way door',
    oneLine:
      'The simplest CNI, kept on defaults. Swapping to Cilium is a rebuild, not a config change.',
    depth: 'deep',
    body: [
      'Flannel gives every pod its own IP on one flat network and tunnels pod-to-pod traffic between hosts over VXLAN. It does not do names, load balancing, policy-as-code, or observability. That minimalism is the reason it was chosen: learn the platform layers first, on the CNI that hides the least.',
      'Cilium is the eventual destination, and deferring it was an explicit trade rather than an oversight. But **this is the one non-additive decision in the entire platform**: Flannel to Cilium is not a live migration, it is a full cluster rebuild. Every other choice on this page can be revised in place.',
      'One useful thing fell out of starting simple. k3s’s bundled NetworkPolicy controller enforces policy on plain Flannel, so the cloudflared egress fence works today — the thing Cilium was assumed to be required for turned out not to require it.',
    ],
    gotcha:
      'VXLAN encapsulation means cross-node pod traffic has a smaller usable MTU than the underlying link, invisible until something large and latency-sensitive crosses hosts. And two pods on the *same* node never touch VXLAN at all — so a bug can appear and vanish purely from where the scheduler put things.',
    adr: ['ADR-0011'],
    seeAlso: ['kube-proxy', 'cloudflared-netpol'],
  },
  {
    id: 'endpointslice',
    name: 'EndpointSlice',
    oneLine: 'The live roster of pods passing readiness. Everything routing-related reads this.',
    depth: 'deep',
    body: [
      'A Service selector is a query, and the EndpointSlice is its answer: the current set of pod addresses passing their readiness probe. It is the only object in the routing chain that changes on its own, several times per deploy.',
      'Both routers read it, for different reasons. kube-proxy turns it into kernel rules so ClusterIP traffic reaches a ready pod. Traefik watches it directly and balances to pod IPs itself, skipping DNS and kube-proxy entirely.',
      'This is why readiness probes are a traffic-control mechanism and not a health display. Failing readiness removes an address from here, which removes it from both routers within seconds — and passing it puts a pod into rotation whether or not it is genuinely ready to serve.',
    ],
    gotcha:
      'An empty EndpointSlice is not an error anywhere. The Service still exists, DNS still resolves, the ClusterIP still accepts connections — they just go nowhere, surfacing as a 503 from Traefik or a timeout. "The Service is fine" and "the Service has any backends" are separate questions.',
    seeAlso: ['kube-proxy', 'ingressroute', 'coredns', 'probes'],
  },
  {
    id: 'probes',
    name: 'Readiness and liveness ask different questions',
    oneLine:
      'Readiness controls traffic. Liveness controls restarts. Confusing them turns a slow start into a crash loop.',
    depth: 'deep',
    body: [
      '**Readiness** asks "should this pod receive traffic right now?" A failure removes it from the EndpointSlice and nothing else happens; the pod keeps running and can recover on its own.',
      '**Liveness** asks "is this process beyond saving?" A failure kills the container. That is the right answer for a deadlocked process and the wrong answer for one that is merely busy, slow to warm up, or waiting on a dependency.',
      'The consequences are asymmetric, so the settings should be too: readiness can be tight, liveness should be generous. A liveness probe that fires during a long startup produces a pod killed for the crime of starting — repeatedly, and looking exactly like an application bug.',
    ],
    gotcha:
      'Prometheus is the case in point here. Its WAL replay after INC-2026-005 took real time, and a strict liveness probe during recovery would have killed it mid-replay — turning a recoverable full disk into an unrecoverable restart loop.',
    incidents: ['INC-2026-005'],
    seeAlso: ['endpointslice', 'prometheus-pull'],
  },
  {
    id: 'kubelet',
    name: 'kubelet',
    oneLine:
      'The one agent per node that turns desired state into running containers, and reports back what is true.',
    depth: 'deep',
    body: [
      'The API server never runs anything. It stores intent. kubelet, on each node, watches for the pods assigned to its node, asks the container runtime to start them, runs the probes, and writes observed status back.',
      'That split is why `kubectl get pod` can honestly show a pod that does not exist yet, and why deleting a Node object does not stop its containers: the record and the reality are maintained by different components that converge, rather than being the same thing.',
      'It is also why a node that loses contact with the API server keeps running its workloads. Nothing about the control plane being unreachable tells kubelet to stop — which is exactly what kept every app serving through INC-2026-003 while the control plane restarted seven times.',
    ],
    gotcha:
      'kubelet reports what it observes, so a pod stuck `Terminating` usually means a real resource — a mount, a finalizer, a device — has not actually let go yet. Force-deleting the object removes the record and not the thing, which is how orphans get created.',
    incidents: ['INC-2026-003', 'INC-2026-002'],
    seeAlso: ['control-plane-taint', 'probes', 'csi'],
  },

  /* ===== A03 WORKLOAD ================================================== */
  {
    id: 'app-of-apps',
    name: 'App-of-apps',
    oneLine: 'Bootstrapped once with Helm, then Argo CD manages Argo CD.',
    depth: 'deep',
    body: [
      'Argo CD was installed once, imperatively, with Helm — then immediately handed a root `Application` pointing at this repository, whose children are every other Application including its own. After that bootstrap, nothing about the platform is applied by hand.',
      'The pattern resolves the obvious paradox neatly: the tool that reconciles everything cannot reconcile its own installation until it exists. So it is installed once and adopted, and the imperative step never has to be repeated. There are 17 Applications declared in git — one root and sixteen children.',
      'What is deliberately *not* in git: runtime Secrets. They are created imperatively and left untracked, because secrets management is a deferred project. Under GitOps that has a sharp edge — `selfHeal` would happily strip a live Secret that git does not know about.',
    ],
    gotcha:
      'Size a GitOps controller for its recovery burst, not steady state. INC-2026-004: restarting the application controller made it render Loki, Alloy, kube-prometheus-stack and Immich at once, the repo-server blew past its 256 MiB limit, and OOM kills surfaced as gRPC timeouts and connection-refused. Request is now 128 MiB with a 1 GiB limit.',
    config: {
      path: 'k8s/argocd/values.yaml',
      code: `repoServer:
  resources:
    requests:
      cpu: 100m
      memory: 128Mi
    limits:
      # Rendering several large Helm applications after a
      # controller outage is a burst, not steady state.
      memory: 1Gi`,
    },
    adr: ['ADR-0042', 'ADR-0043', 'ADR-0044', 'ADR-0046'],
    incidents: ['INC-2026-004'],
    seeAlso: ['argo-rollouts', 'secrets-deferred'],
  },
  {
    id: 'secrets-deferred',
    name: 'Secrets are deliberately not in git',
    oneLine:
      'No SOPS, no age, no encrypted values in the repository. Secrets are created imperatively and left untracked.',
    depth: 'deep',
    body: [
      'Every Secret this platform needs — the Cloudflare token, the tunnel token, Tailscale OAuth credentials, database passwords — is created with `kubectl create secret` and never committed in any form, encrypted or otherwise.',
      'That is a staged decision rather than a permanent one. Encrypted-secrets-in-git (SOPS with age) and later an external store are real projects with real failure modes, and adopting them while the rest of the platform was still being learned would have meant debugging two unfamiliar systems at once.',
      'The cost is honest and specific: a rebuild is not fully reproducible from this repository alone. Manifests come back; credentials have to be re-supplied by hand from wherever they actually live.',
    ],
    gotcha:
      'This interacts badly with `selfHeal`. An Application that prunes and self-heals will strip a live Secret it cannot see in git, so the untracked objects have to stay genuinely outside any Application’s scope — not merely absent from a directory Argo happens to be watching.',
    adr: ['ADR-0003'],
    seeAlso: ['app-of-apps', 'cert-manager-dns01'],
  },
  {
    id: 'argo-rollouts',
    name: 'Argo Rollouts, blue/green',
    oneLine:
      'Canary and blue/green exercised on a throwaway app before anything real depended on them.',
    depth: 'deep',
    body: [
      'A `Rollout` replaces a Deployment and adds a strategy controlling how new pods take traffic. Canary shifts a percentage; blue/green stands the new version up at full scale alongside the old one and waits for a human.',
      'Both were exercised live on `whoami` — an app small enough to break deliberately — and the committed example is blue/green with `autoPromotionEnabled: false`. The preview Service gets its own internal `IngressRoute`, so a full-scale new version can be inspected at a real URL while every real request still goes to the active one.',
      'The useful distinction it teaches is between the **traffic** decision and the **control** decision. Rollouts owns pod lifecycle and which Service is "active"; Traefik owns which requests reach which Service. Those are different systems, and the integration between them is where the bugs live.',
    ],
    gotcha:
      'The Service names are historical — `whoami-stable` is the active service and `whoami-canary` is the blue/green preview, left over from the canary experiment. Roles are reassigned in the Rollout spec rather than renaming the objects, which is the right call for live traffic and a trap when reading the manifest.',
    config: {
      path: 'k8s/example-app/rollout.yaml',
      code: `strategy:
  blueGreen:
    activeService: whoami-stable    # 100% of real traffic
    previewService: whoami-canary   # full-scale, inspect first
    autoPromotionEnabled: false
    scaleDownDelaySeconds: 30`,
    },
    adr: ['ADR-0045', 'ADR-0047'],
    seeAlso: ['app-of-apps', 'ingressroute'],
  },
  {
    id: 'immich-migration',
    name: 'The Immich migration',
    oneLine:
      'Moving a 350 GiB photo library onto Longhorn is what forced every storage decision on this page.',
    depth: 'deep',
    body: [
      'Immich was the first workload holding data that genuinely could not be lost or casually rebuilt, and moving it is what turned storage from a design discussion into an operational one.',
      'Three of the five incident reports come out of that window. The engine could not see a filesystem mounted too late (INC-2026-001). Volumes stayed attached to a node being retired because snapshot tickets outlived their work (INC-2026-002). And the rebuild’s write stream starved etcd badly enough to restart the control plane seven times (INC-2026-003).',
      'None of those are Immich bugs. They are the difference between a storage layer that has been configured and one that has been operated under load — which is the whole reason the migration was worth doing slowly.',
    ],
    gotcha:
      'Immich is reached at `immich.in.neovara.uk` — an internal name. The photo library has never been exposed to the public internet, and that exposure decision is encoded in the hostname rather than in a list somewhere that could drift.',
    incidents: ['INC-2026-001', 'INC-2026-002', 'INC-2026-003'],
    seeAlso: ['longhorn', 'single-copy-default', 'hostname-convention', 'usb-ssd-ceiling'],
  },
  {
    id: 'single-writer',
    name: 'Single-writer storage does not scale sideways',
    oneLine:
      'A volume only one pod can write means the app cannot be horizontally scaled, whatever `replicas` says.',
    depth: 'deep',
    body: [
      'Nextcloud writes user files to a persistent volume with a single-writer access mode. Raising `replicas` to 2 does not double capacity; it produces a second pod that cannot attach the volume — or, worse, one that can and corrupts it.',
      'The constraint lives in the storage, not the Deployment. So "can this app scale out?" is really "can its state be shared or partitioned?", and for most self-hosted file applications the answer is no without a different storage backend entirely.',
      'Worth knowing before an outage rather than during one, because the scaling knob is right there in the manifest and gives no warning at all.',
    ],
    gotcha:
      'The PVC to volume to mount chain has to hold at every link for the pod to start — and `fsGroup` in `securityContext` is the field that decides whether the mounted volume is actually *writable* by the process. A volume that mounts and then refuses writes is usually that field, not a storage fault.',
    seeAlso: ['pvc-chain', 'single-copy-default'],
  },
  {
    id: 'prometheus-pull',
    name: 'Prometheus, and why it is currently stopped',
    oneLine:
      'Deliberately scaled to zero: its own I/O reproduced the incident that took down the control plane.',
    depth: 'deep',
    body: [
      'Prometheus pulls metrics on a schedule from targets it discovers through `ServiceMonitor` objects — the Operator pattern applied to monitoring, where a CRD describes what to scrape and a controller reconfigures the server.',
      'It sits at `replicas: 0` right now, and that is a decision rather than a fault. Its WAL replay and compaction produced enough sustained I/O on the shared Dell SSD to reproduce INC-2026-003, so it stays stopped until the control plane moves off that device under issue #49.',
      'Before that it had its own incident. Retention was 15 days against a 10 GiB volume; the volume filled, WAL replay could not preallocate a chunk, and it panicked with ENOSPC. The PVC was expanded online to 20 GiB and Prometheus recovered itself, discarding inconsistent head chunks and replaying the WAL.',
    ],
    gotcha:
      'Retention is a **time** objective, not a storage bound — nothing in `retention: 15d` promises the data will fit. Size has to follow observed ingestion plus WAL, plus headroom for the recovery path, because the moment a stateful service needs the most disk is the moment it is already in trouble.',
    config: {
      path: 'k8s/monitoring/values-kube-prometheus-stack.yaml',
      code: `prometheus:
  prometheusSpec:
    # Its WAL replay/compaction reproduced INC-2026-003 even
    # after the PVC expansion. Restore to 1 only after
    # control-plane issue #49.
    replicas: 0
    retention: 15d`,
    },
    incidents: ['INC-2026-005', 'INC-2026-003'],
    seeAlso: ['usb-ssd-ceiling', 'probes', 'pvc-chain', 'loki-labels'],
  },
  {
    id: 'loki-labels',
    name: 'Loki indexes labels, not text',
    oneLine:
      'That one choice is the whole design: cheap to ingest, cheap to store, and only as queryable as your labels.',
    depth: 'deep',
    body: [
      'Loki does not build a full-text index. It indexes a small set of labels per stream and stores the log lines as compressed chunks. Queries find streams by label, then scan the chunks.',
      'The consequence is a genuine trade rather than a limitation: ingestion and storage are dramatically cheaper than a search engine, and a query that cannot be narrowed by labels first is expensive. Label design *is* the schema.',
      'The matching trap is high cardinality. Putting something like a request ID in a label multiplies streams and destroys the property the whole design depends on — and the fix is almost always fewer labels, not more.',
    ],
    gotcha:
      'Collection is a per-node file problem, which is why Alloy is a DaemonSet and not a Deployment. Splitting a workload N ways does not divide its cost by N — a DaemonSet multiplies its footprint by the node count, which is correct here and wrong for most things.',
    seeAlso: ['daemonset-vs-deployment', 'prometheus-pull'],
  },
  {
    id: 'daemonset-vs-deployment',
    name: 'DaemonSet vs Deployment',
    oneLine:
      'Two placement models: "one per node, wherever nodes are" against "N copies, scheduler’s choice".',
    depth: 'deep',
    body: [
      'A Deployment says how many copies should exist and lets the scheduler place them. A DaemonSet says every node gets exactly one, and adding a node adds a pod without anyone asking for it.',
      'The deciding question is whether the work is *about the node*. Log collection reads that node’s files; CNI and CSI plugins configure that node’s kernel and mounts. None of that can be done on another node’s behalf. Everything else is a Deployment.',
      'The cost model differs accordingly. A DaemonSet’s resource requests are multiplied by node count, so a small footprint that looks harmless is really a per-node tax that grows as the cluster does.',
    ],
    gotcha:
      'Longhorn’s components are a mix, and it matters: the manager and CSI node plugin are per-node DaemonSets, while the CSI controller sidecars are leader-elected Deployments whose chart default of 3 replicas is hot-standby HA that a three-node cluster does not need. They are set to 1 here on purpose.',
    seeAlso: ['loki-labels', 'csi', 'flannel'],
  },

  /* ===== A04 VOLUMES =================================================== */
  {
    id: 'longhorn',
    name: 'Longhorn',
    oneLine:
      'Turns the workers’ dedicated disks into Kubernetes block storage, with replicas it places and rebuilds itself.',
    depth: 'deep',
    body: [
      'Longhorn runs as pods and presents block volumes through CSI. Each worker contributes a dedicated disk mounted at `/var/lib/longhorn`, and Longhorn stores each volume’s replicas there as sparse files, placing and rebuilding them on its own.',
      'The disk is deliberately its own device rather than a directory on the OS disk. Every worker gets a Proxmox-managed `scsi1`, formatted ext4 with label `k3s-data`, and the k3s agent is ordered *after* that mount — because a Longhorn path that silently falls back to the root filesystem is a data-loss shape, not an inconvenience.',
      'Worker 1’s data disk comes from the Dell thin pool on the external USB SSD; worker 3’s comes from `longhorn-hdd`, a separate physical HDD datastore, so it never lands on the ASRock’s system SSD.',
    ],
    gotcha:
      'A container’s mount namespace is a snapshot taken when it starts. INC-2026-001: the Longhorn filesystem was mounted *after* Longhorn was already running, so the instance-manager kept a bind-mounted view of the pre-mount directory and could not see the engine binary written to the real one. Same path, two filesystems, ENOENT.',
    config: {
      path: 'ansible/roles/longhorn_node/tasks/main.yml',
      code: `- name: Mount the Longhorn data filesystem by label
  ansible.posix.mount:
    path: "{{ longhorn_mount_path }}"
    src: "LABEL={{ longhorn_data_label }}"
    fstype: ext4
    state: mounted

# ...then a k3s-agent drop-in orders startup AFTER it.`,
    },
    adr: ['ADR-0021', 'ADR-0051', 'ADR-0052'],
    incidents: ['INC-2026-001', 'INC-2026-002', 'INC-2026-003'],
    seeAlso: ['single-copy-default', 'csi', 'pvc-chain', 'usb-ssd-ceiling'],
  },
  {
    id: 'single-copy-default',
    name: 'One data copy by default',
    oneLine:
      'Every Longhorn volume here holds exactly one copy. Redundancy is a promotion I make per volume, not a default.',
    depth: 'deep',
    body: [
      'The obvious thing to draw on a diagram like this is two replicas per volume, neatly spread across both workers. It would be wrong. Every current Longhorn volume finishes with `numberOfReplicas: 1`.',
      'That was a deliberate reversal. An earlier decision split development and production data by StorageClass name, with production getting two copies. After a real second host arrived, the priority changed from automatic node-loss continuity to **usable capacity and operator-led learning**: promote the volumes that turn out to matter, once their importance and capacity cost have actually been observed.',
      'So the honest statement is that no volume currently survives losing the host beneath it. That is a known position with an owner, not a gap — and there is a second-order caveat worth stating: everything Dell-side traces back through one external USB SSD, so even two copies would protect against VM failure, not against that device.',
    ],
    gotcha:
      'A PVC’s class name no longer tells you its durability. The class `longhorn-replicated` still exists — because bound claims reference it and `storageClassName` is immutable — but it creates one copy like all the others. Read the Longhorn Volume’s replica count, never the class name.',
    config: {
      path: 'k8s/longhorn/values.yaml',
      code: `persistence:
  defaultClass: false
  defaultClassReplicaCount: 1   # DATA copies per volume

defaultSettings:
  defaultDataPath: /var/lib/longhorn   # the dedicated scsi1 disk
  defaultReplicaCount: 1               # for volumes made outside a class`,
    },
    adr: ['ADR-0051', 'ADR-0021'],
    seeAlso: ['longhorn', 'usb-ssd-ceiling', 'pvc-chain'],
  },
  {
    id: 'csi',
    name: 'CSI',
    oneLine: 'The interface that lets storage plug into Kubernetes without living in Kubernetes.',
    depth: 'deep',
    body: [
      'CSI is the contract that got storage drivers out of the Kubernetes tree. A driver implements a handful of gRPC calls — create, delete, attach, detach, mount, unmount, expand — and Kubernetes never needs to know what is behind them.',
      'It splits across two places for a reason. A controller component handles cluster-level operations like provisioning, while a **node plugin runs on every node** as a DaemonSet, because attaching a device and mounting it into a pod’s namespace can only be done locally.',
      'That split is also why online expansion works at all: growing Prometheus’s volume from 10 to 20 GiB during INC-2026-005 was a driver call plus a filesystem resize, with no manifest rewrite and no rebuild.',
    ],
    gotcha:
      'The node plugin mounts into a namespace, and namespaces are snapshots. Anything that changes the host’s mount table after a pod has started is invisible to that pod — the mechanism behind INC-2026-001, and the reason mount ordering is a hard invariant rather than a nicety.',
    incidents: ['INC-2026-001', 'INC-2026-005'],
    seeAlso: ['longhorn', 'pvc-chain', 'daemonset-vs-deployment'],
  },
  {
    id: 'pvc-chain',
    name: 'PVC → PV → StorageClass',
    oneLine: 'A claim, the volume that satisfies it, and the rule that made the volume appear.',
    depth: 'deep',
    body: [
      'A pod does not reference storage. It references a **PersistentVolumeClaim** — a request for a size and an access mode. The claim is matched to a **PersistentVolume**, the actual thing with bytes behind it. If none exists, the **StorageClass** named in the claim tells a provisioner to create one.',
      'The indirection is what makes a manifest portable: the same claim gets a Longhorn volume here and something else elsewhere, because the claim describes need and the class describes fulfilment.',
      'It also means several independent things must all be true before a pod starts — the claim is Bound, the volume is attached to the right node, the filesystem is mounted into the container, and the process can actually write to it. Each has a different failure signature.',
    ],
    gotcha:
      '`storageClassName` on a bound PVC is immutable. That single fact shapes real decisions: it is why the misleadingly-named `longhorn-replicated` class still exists, since renaming it would mean disruptively replacing every claim and PV referencing it without changing the driver underneath at all.',
    seeAlso: ['single-copy-default', 'csi', 'single-writer', 'longhorn'],
  },

  /* ===== A05 GUESTS ==================================================== */
  {
    id: 'worker-parity',
    name: 'One lifecycle for every worker',
    oneLine:
      'Both workers come from a single parameterized Terraform resource. Placement and capacity are arguments, not copies.',
    depth: 'deep',
    body: [
      'The two workers differ in almost every dimension — different host, different vCPU and RAM, different OS disk size, different data datastore, different cache mode, different backup flags. They are still one `for_each` resource.',
      'Everything that differs is a value in a map, so adding the third worker is a map entry rather than a copied resource block. The alternative — duplicated blocks that drift apart one edit at a time — is how infrastructure code rots.',
      'The same discipline runs through Ansible: shared roles for what every node needs, with per-machine specifics passed in, rather than a role per machine.',
    ],
    gotcha:
      'Worker 3 is cloned *from* a template on the Dell host but *runs* on the ASRock host, so `node_name` and `clone_node_name` are legitimately different values. Reading that as a mistake and "fixing" them to match breaks the clone.',
    config: {
      path: 'terraform/terraform.tfvars',
      code: `workers = {
  k3s-worker-1 = {
    node_name         = "pve-dell"
    cores = 12,  memory = 18432
    data_datastore_id = "local-lvm"
    data_disk_size    = 650
  }
  k3s-worker-3 = {
    node_name         = "pve-asrock"
    clone_node_name   = "pve-dell"   # clone source, not placement
    cores = 6,   memory = 12288
    data_datastore_id = "longhorn-hdd"
    data_disk_size    = 1300
  }
}`,
    },
    adr: ['ADR-0019', 'ADR-0053', 'ADR-0050'],
    seeAlso: ['ram-never-overcommitted', 'terraform-vs-ansible'],
  },
  {
    id: 'terraform-vs-ansible',
    name: 'Terraform provisions, Ansible configures',
    oneLine:
      'Two tools because these are two different problems: whether a thing exists, and what state it is in.',
    depth: 'deep',
    body: [
      'Terraform owns VM existence, sizing, disks and addresses — questions with a declarative answer and a state file. Ansible owns what is true *inside* a VM: packages, mounts, systemd units, k3s itself.',
      'Collapsing them is tempting and wrong in both directions. Terraform has no good model for "run this until the node converges"; Ansible has no good model for "this VM should not exist any more". Keeping the seam visible means each tool does the thing it is actually good at.',
      'The seam is cloud-init. Terraform stamps in the user and SSH key at clone time, which is exactly enough for Ansible to take over — and it is why the k3s nodes use one key pair and the Proxmox hosts another.',
    ],
    gotcha:
      'The Proxmox provider endpoint is a MagicDNS name, so `terraform apply` depends on the tailnet being up. That is a deliberate trade for being able to apply from anywhere, and it makes the tailnet infrastructure for the infrastructure.',
    adr: ['ADR-0001', 'ADR-0007', 'ADR-0002'],
    seeAlso: ['worker-parity', 'tailscale-two-mechanisms'],
  },
  {
    id: 'ram-never-overcommitted',
    name: 'Overcommit CPU, never RAM',
    oneLine:
      'vCPUs are schedulable threads, so 16 on 14 is fine. A host OOM kill against the server VM takes etcd, and etcd takes the cluster.',
    depth: 'deep',
    body: [
      'The Dell host has 14 threads and 30 GiB. It hands out 16 vCPU and 24 GiB, which looks like two instances of the same decision and is not.',
      'Overcommitting **CPU** is safe because a vCPU is just a thread the hypervisor schedules: contention costs latency, and the guest waits. Overcommitting **RAM** is not, because there is nothing to wait for — the host reclaims pages by killing a process, and the largest process on the box is a VM.',
      'If that VM is the server node, the kill takes etcd with it, and losing etcd is losing the cluster. So roughly 5 GiB stays permanently unallocated as host reserve, and it is not available for "just one more workload".',
    ],
    gotcha:
      'The 24-of-30 GiB figure is Dell-side only — worker 3’s 12 GiB comes out of the ASRock host’s budget. This is why capacity grows by adding a host and never by adding a VM, and why the off-limits NVMe is not an answer to running out of room.',
    adr: ['ADR-0020'],
    seeAlso: ['embedded-etcd', 'usb-ssd-ceiling', 'proxmox-quorum', 'nvme-exclusion'],
  },

  /* ===== A06 METAL ===================================================== */
  {
    id: 'proxmox-quorum',
    name: 'Two-node quorum',
    oneLine:
      'Losing either member makes the cluster filesystem read-only. Accepted until a third host lands.',
    depth: 'deep',
    body: [
      'The two hosts are one Proxmox cluster, not two independent hypervisors. That buys a single API endpoint, one Terraform provider, one token, and normal node lifecycle operations — the reason to do it at all.',
      'A two-member cluster has a specific, known failure mode: quorum needs both, so losing one makes `pmxcfs` read-only. Running guests keep running, but configuration changes are blocked and cold-start `onboot` guests wait until quorum returns.',
      'That is accepted as a temporary stage rather than solved. A QDevice would paper over it and is deliberately not installed — the actual fix is the third host, which is planned, and adding a tie-breaker now would mean carrying it forever for a problem about to disappear.',
    ],
    gotcha:
      'Read-only `pmxcfs` does not announce itself as a quorum problem. It surfaces as Terraform failing to write, or a VM refusing to start, on a cluster where every guest looks perfectly healthy — so it is worth recognising the shape before meeting it.',
    adr: ['ADR-0049'],
    seeAlso: ['i219v-patch', 'ram-never-overcommitted', 'terraform-vs-ansible'],
  },
  {
    id: 'i219v-patch',
    name: 'The patched I219-V',
    oneLine:
      'This host’s NIC works through an unsigned driver patch pinned to one exact kernel ABI. Upgrades are held.',
    depth: 'deep',
    body: [
      'The ASRock board’s Intel I219-V NIC does not work on the stock kernel. It works because of a patched `e1000e` module built against one specific kernel ABI, `7.0.2-6-pve`, and that module is unsigned.',
      'So the host deliberately holds `proxmox-default-kernel`, `proxmox-kernel-7.0` and the matching signed kernel package. A routine `apt upgrade` pulling a new kernel would produce a machine with no network on next boot — recoverable only at the physical console.',
      'The rule that falls out: before any upgrade is approved, `apt-get -s dist-upgrade` must show no kernel install or removal. The holds do not come off until a replacement module has been rebuilt, tested against the physical NIC, and local console recovery is available.',
    ],
    gotcha:
      'This is the one place where "keep it patched" is the wrong instinct. The failure is silent until reboot, there are no remote hands, and the machine is one of two quorum members — so a kernel upgrade here is a change with a physical-access prerequisite, not a maintenance task.',
    seeAlso: ['proxmox-quorum'],
  },
  {
    id: 'usb-ssd-ceiling',
    name: 'The USB-SSD latency ceiling',
    oneLine:
      'Every Dell-side disk is one external SSD. Its worst-case latency is the floor under everything above it.',
    depth: 'deep',
    body: [
      'The server VM’s OS disk, worker 1’s OS disk and worker 1’s 650 GB Longhorn data disk are all logical volumes in one thin pool on one external USB SSD. Three logical devices, one physical one, over USB.',
      'INC-2026-003 is what that costs. A Longhorn rebuild wrote ~36 MiB/s to worker 1’s data disk; etcd’s linearizable reads and lease updates stretched to 5–13 seconds; the controller manager lost leader election; and systemd restarted the single control plane seven times. Each restart reopened and defragmented etcd on the same saturated device.',
      'The lesson generalises past this hardware: **a VM boundary is not a performance domain.** Two guests sharing a physical device share its tail latency, and no amount of CPU or memory isolation changes that.',
    ],
    gotcha:
      'This is why Prometheus sits at `replicas: 0` and why bulk rebuilds are rate-limited rather than run flat out. The mitigation is not tuning — it is moving etcd off this device, which is what issue #49 is for.',
    adr: ['ADR-0021'],
    incidents: ['INC-2026-003', 'INC-2026-005'],
    seeAlso: ['embedded-etcd', 'longhorn', 'prometheus-pull', 'nvme-exclusion'],
  },
  {
    id: 'nvme-exclusion',
    name: 'The off-limits NVMe',
    oneLine:
      'Windows and personal data. Never a pool, never a PV, never "free space". Capacity grows by adding hosts.',
    depth: 'deep',
    body: [
      'The laptop has a perfectly good internal 1 TB NVMe drive sitting next to a saturated external USB SSD. It holds Windows and personal data, and it is strictly off-limits: not a storage pool, not an LVM physical volume, not a mount, not a passthrough target.',
      'It is written down as a hard constraint precisely because the temptation is so reasonable. Every capacity and latency problem on this page has an obvious solution that is one `pvcreate` away from destroying data that is not replaceable.',
      'So capacity grows by adding physical hosts — which is what the ASRock machine was, and what the planned third node is. Never by reaching for that disk, and never "just for etcd performance".',
    ],
    gotcha:
      'The constraint has to be restated in the AI-context file and the README rather than merely remembered, because it is the one decision where the correct engineering answer and the correct answer diverge. Anything reasoning from performance data alone keeps proposing it.',
    adr: ['ADR-0022'],
    seeAlso: ['usb-ssd-ceiling', 'ram-never-overcommitted', 'asrock-hdd'],
  },
  {
    id: 'asrock-hdd',
    name: 'A separate datastore, on purpose',
    oneLine:
      'Worker 3’s data disk comes from a physical HDD datastore, never from the SSD holding Proxmox.',
    depth: 'deep',
    body: [
      'The ASRock host keeps its system SSD for Proxmox and worker 3’s 40 GB OS disk. Its spinning disk is a separate Proxmox-managed datastore, `longhorn-hdd`, and that is what supplies the 1300 GB data disk.',
      'Making it a datastore rather than a passthrough disk means Proxmox owns its lifecycle like any other storage. The separation is what stops bulk Longhorn traffic from landing on the same device as the hypervisor — the exact mistake the Dell side is still living with.',
      'Backup and replication are off for that disk and the cache mode is `none`: it holds replaceable replica data, and its durability story is Longhorn’s job rather than Proxmox’s.',
    ],
    gotcha:
      'This is the fix for INC-2026-003 applied *in advance* on the second host, which is the useful pattern — the Dell side cannot be fixed this way without moving etcd, so the new machine got the layout the old one should have had.',
    adr: ['ADR-0052'],
    incidents: ['INC-2026-003'],
    seeAlso: ['longhorn', 'usb-ssd-ceiling', 'worker-parity'],
  },
]

export const conceptById = (id: string) => CONCEPTS.find((c) => c.id === id)
