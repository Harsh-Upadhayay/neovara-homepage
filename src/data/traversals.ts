/*
 * Traversals.
 *
 * A path is not a widget bolted onto the map — it is the same object as the
 * site's navigation. Running one flies the camera along a curve that pierces the
 * shells, and each hop is one sentence about the single component handling the
 * request at that moment.
 *
 * The hops do NOT descend monotonically, and that is the point. A real request
 * climbs back out to A02 for DNS and again for endpoint resolution before it
 * reaches an app. Watching the comet go back out is more honest than a tidy
 * spiral would be.
 *
 * Each path is chosen to teach something the others cannot:
 *   public-request  the whole stack, edge to physical disk
 *   admin-access    the private path, and why Tailscale is two mechanisms
 *   gitops-sync     how a commit becomes a running pod
 *   incident-003    a real outage, replayed as a route
 */

export interface Hop {
  /** Component id from `components.ts`. */
  component: string
  note: string
  conceptId?: string
}

export interface Traversal {
  id: string
  name: string
  /** One line for the picker. What question does this path answer? */
  blurb: string
  /** Set for the path that replays a real failure rather than normal operation. */
  kind?: 'normal' | 'incident'
  hops: Hop[]
}

export const TRAVERSALS: Traversal[] = [
  {
    id: 'public-request',
    name: 'A public request',
    blurb:
      'Someone opens audiobookshelf.neovara.uk from outside the house. Fifteen hops later a byte comes off an external SSD.',
    hops: [
      {
        component: 'browser',
        note: 'A browser somewhere asks for audiobookshelf.neovara.uk. The name has no `.in.`, so this one is public.',
        conceptId: 'hostname-convention',
      },
      {
        component: 'cf-dns',
        note: 'Cloudflare answers with its own edge address. My home IP appears nowhere in public DNS.',
        conceptId: 'cloudflare-tunnel',
      },
      {
        component: 'cf-edge',
        note: 'Public TLS terminates here. Now the request needs a way into the house — and there is no way in. No port is open.',
        conceptId: 'cloudflare-tunnel',
      },
      {
        component: 'cloudflared',
        note: 'It never needed one. This pod dialled OUT earlier and held the connection open; the request arrives as traffic on a connection that already existed.',
        conceptId: 'cloudflare-tunnel',
      },
      {
        component: 'coredns',
        note: 'cloudflared resolves traefik.traefik.svc.cluster.local and gets back an address. Not a port — an A record has no room for one.',
        conceptId: 'coredns',
      },
      {
        component: 'traefik-svc',
        note: 'It dials that address on port 80. The 80 came from cloudflared’s own config, not from the DNS answer.',
        conceptId: 'port-vs-targetport',
      },
      {
        component: 'kube-proxy-w1',
        note: 'Kernel rules rewrite ClusterIP:80 to a real pod IP on port 8000 — the targetPort. Both pods are on worker 1, so this hop never touches VXLAN.',
        conceptId: 'kube-proxy',
      },
      {
        component: 'netpol-cloudflared',
        note: 'The fence checks the connection — and because egress is evaluated after that rewrite, the port it sees is 8000. This is why the policy says 8000, not 80.',
        conceptId: 'cloudflared-netpol',
      },
      {
        component: 'traefik',
        note: 'Traefik reads Host: audiobookshelf.neovara.uk. This is the job an L4 door cannot do, and the reason one tunnel serves every hostname.',
        conceptId: 'traefik-clusterip',
      },
      {
        component: 'ingressroutes',
        note: 'One IngressRoute matches that Host and names a Service to send it to.',
        conceptId: 'ingressroute',
      },
      {
        component: 'endpointslice',
        note: 'Traefik does not ask DNS again. It watches the API and balances straight to ready pod IPs from here — skipping CoreDNS and kube-proxy entirely on this hop.',
        conceptId: 'endpointslice',
      },
      {
        component: 'audiobookshelf',
        note: 'The pod serves the request. Its Service maps port 80 to a NAMED container port, `http`, resolved against the pod spec rather than a number.',
        conceptId: 'port-vs-targetport',
      },
      {
        component: 'csi-w1',
        note: 'Serving audio means reading a file, and that file is on a mounted volume — mounted here, by the CSI node plugin.',
        conceptId: 'csi',
      },
      {
        component: 'rep-abs',
        note: 'One Longhorn replica. Not one of two — the only copy, by a decision made on purpose.',
        conceptId: 'single-copy-default',
      },
      {
        component: 'sda',
        note: 'Which is a sparse file under /var/lib/longhorn, on scsi1, in a thin pool, on an external USB SSD plugged into a laptop. That device’s latency is the floor under every shell above it.',
        conceptId: 'usb-ssd-ceiling',
      },
    ],
  },

  {
    id: 'admin-access',
    name: 'Reaching it as the operator',
    blurb:
      'How I run kubectl and open the Proxmox UI from anywhere, with nothing published and no VPN server to run.',
    hops: [
      {
        component: 'browser',
        note: 'My laptop, on some other network. It is a member of the tailnet, which is the only credential that matters here.',
        conceptId: 'tailscale-two-mechanisms',
      },
      {
        component: 'ts-coord',
        note: 'Tailscale’s coordination server introduces the two peers and exchanges keys. It never carries the traffic itself — that goes direct, or over a relay if direct fails.',
        conceptId: 'tailscale-two-mechanisms',
      },
      {
        component: 'ts-apiproxy',
        note: 'For kubectl, the Operator’s API server proxy answers on the tailnet. Port 6443 is published nowhere; there is no inbound rule anywhere that allows this.',
        conceptId: 'tailscale-two-mechanisms',
      },
      {
        component: 'kube-apiserver',
        note: 'The proxy forwards to the real API server, and Tailscale identity is mapped to Kubernetes RBAC. Being on the tailnet is authentication, not authorisation.',
        conceptId: 'control-plane-taint',
      },
      {
        component: 'etcd',
        note: 'Every read and write lands here. The API server is the only thing that talks to etcd — everything else, including kubectl, is a client of the API server.',
        conceptId: 'embedded-etcd',
      },
      {
        component: 'ts-operator',
        note: 'For a dashboard rather than kubectl, the same Operator implements `loadBalancerClass: tailscale`, giving that Service its own tailnet address instead of a public route.',
        conceptId: 'tailscale-two-mechanisms',
      },
      {
        component: 'traefik',
        note: 'Internal hostnames under `.in.neovara.uk` still route through Traefik — the same front door as public traffic, reached by a different road.',
        conceptId: 'hostname-convention',
      },
      {
        component: 'cert-manager',
        note: 'And those internal hosts get real certificates by DNS-01, because they have no public route for HTTP-01 to validate against.',
        conceptId: 'cert-manager-dns01',
      },
      {
        component: 'pve-dell',
        note: 'The hypervisor itself is a separate mechanism: `tailscaled` installed on the host by Ansible. That is what makes the Proxmox UI and node SSH reachable — and why terraform apply works off-LAN at all.',
        conceptId: 'tailscale-two-mechanisms',
      },
    ],
  },

  {
    id: 'gitops-sync',
    name: 'A commit becomes a running pod',
    blurb: 'What actually happens between pushing to this repository and a container starting.',
    hops: [
      {
        component: 'argo-apps',
        note: 'A root Application watches this repository. Its children are every other Application — including the one that manages Argo CD itself.',
        conceptId: 'app-of-apps',
      },
      {
        component: 'argocd',
        note: 'The repo-server renders the manifests: Helm charts templated, values applied, output compared against live state. This is the step that ran out of memory in INC-2026-004.',
        conceptId: 'app-of-apps',
      },
      {
        component: 'kube-apiserver',
        note: 'Differences are applied as ordinary API calls. Argo CD has no special privileges here — it is a client with a ServiceAccount, like anything else.',
        conceptId: 'control-plane-taint',
      },
      {
        component: 'etcd',
        note: 'The desired state is now written down. Nothing is running yet; the API server stores intent and never executes it.',
        conceptId: 'embedded-etcd',
      },
      {
        component: 'kubelet-w3',
        note: 'The scheduler assigns the pod to a node, and that node’s kubelet notices. It pulls the image, starts the container, runs the probes, and reports back what is actually true.',
        conceptId: 'kubelet',
      },
      {
        component: 'whoami',
        note: 'For a Rollout rather than a Deployment, Argo Rollouts owns how the new version takes traffic — blue/green here, with promotion waiting on a human.',
        conceptId: 'argo-rollouts',
      },
      {
        component: 'endpointslice',
        note: 'Once readiness passes, the pod’s address joins the EndpointSlice. That, and only that, is what puts it into rotation.',
        conceptId: 'endpointslice',
      },
      {
        component: 'ingressroutes',
        note: 'And the route was already there, pointing at a Service, waiting for something to be behind it.',
        conceptId: 'ingressroute',
      },
    ],
  },

  {
    id: 'incident-003',
    name: 'INC-2026-003, replayed',
    kind: 'incident',
    blurb:
      'A storage rebuild took down the control plane. The path the failure took is not the path anyone designed.',
    hops: [
      {
        component: 'rep-immich',
        note: 'Immich’s ~292 GiB library is rebuilding onto worker 1. Longhorn writes about 36 MiB/s to that worker’s data disk — ordinary bulk work, on an ordinary volume.',
        conceptId: 'immich-migration',
      },
      {
        component: 'lh-mgr-w1',
        note: 'Longhorn has no reason to slow down. Nothing in Kubernetes tells it that this disk is special, because as far as Kubernetes is concerned it is not.',
        conceptId: 'longhorn',
      },
      {
        component: 'sda',
        note: 'Here is the part no manifest describes: worker 1’s data disk and the server VM’s OS disk are logical volumes in the same thin pool, on the same physical USB SSD.',
        conceptId: 'usb-ssd-ceiling',
      },
      {
        component: 'k3s-server-1',
        note: 'A VM boundary is not a performance domain. The control-plane guest is isolated for CPU and memory, and shares tail latency with the rebuild completely.',
        conceptId: 'ram-never-overcommitted',
      },
      {
        component: 'etcd',
        note: 'etcd’s linearizable reads and lease updates stretch to 5–13 seconds. Nothing has crashed; the disk is simply too slow for the only component here that cannot tolerate that.',
        conceptId: 'embedded-etcd',
      },
      {
        component: 'kube-apiserver',
        note: 'The controller manager misses its lease renewal and loses leader election. Losing that lease is fatal to the k3s process, so it exits — and systemd restarts it. Seven times.',
        conceptId: 'control-plane-taint',
      },
      {
        component: 'ts-apiproxy',
        note: 'From outside, the Tailscale API proxy looks broken. It is fine. An API proxy cannot be judged independently of the control plane underneath it.',
        conceptId: 'tailscale-two-mechanisms',
      },
      {
        component: 'audiobookshelf',
        note: 'Meanwhile every application keeps serving. kubelet does not need the API server to keep running what it already started — which is why the outage was invisible from the outside.',
        conceptId: 'kubelet',
      },
      {
        component: 'prometheus',
        note: 'And this is why Prometheus is stopped today. Its own WAL replay reproduced the same contention, so it stays at replicas: 0 until the control plane moves off this disk.',
        conceptId: 'prometheus-pull',
      },
    ],
  },
]

export const traversalById = (id: string) => TRAVERSALS.find((t) => t.id === id)
