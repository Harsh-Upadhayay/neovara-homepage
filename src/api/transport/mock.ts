/*
 * Mock transport.
 *
 * Serves a snapshot taken from the repository itself — terraform.tfvars, the
 * Ansible templates, the k8s manifests. It deliberately behaves like a network:
 * it is async and it can be told to be slow or to fail, so the loading and
 * error states get built and exercised now rather than discovered on the day
 * the real API lands in the cluster.
 */

import { ENDPOINTS, type EndpointPath } from '../types'
import cluster from '../mock/cluster.json'
import nodes from '../mock/nodes.json'
import services from '../mock/services.json'
import metrics from '../mock/metrics.json'
import inventory from '../mock/inventory.json'

const TABLE: Record<EndpointPath, unknown> = {
  [ENDPOINTS.cluster]: cluster,
  [ENDPOINTS.nodes]: nodes,
  [ENDPOINTS.services]: services,
  [ENDPOINTS.metrics]: metrics,
  [ENDPOINTS.inventory]: inventory,
}

const latency = Number(import.meta.env.VITE_API_LATENCY ?? 140)
/** Set to a value between 0 and 1 to exercise the error states. */
const failureRate = Number(import.meta.env.VITE_API_FAILURE_RATE ?? 0)

export const mockTransport = {
  async get<T>(path: string): Promise<T> {
    await new Promise((r) => setTimeout(r, latency))
    if (failureRate > 0 && Math.random() < failureRate) {
      throw new Error(`mock transport: injected failure for ${path}`)
    }
    const body = TABLE[path as EndpointPath]
    if (body === undefined) throw new Error(`mock transport: no fixture for ${path}`)
    return body as T
  },
}
