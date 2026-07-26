/*
 * The only thing the UI imports.
 *
 * Which transport is behind it is a build-time decision (VITE_API_MODE), so
 * swapping the bundled snapshot for a live in-cluster API is an env var and a
 * deploy — not a refactor.
 */

import { ENDPOINTS } from './types'
import type {
  AtlasApi,
  ClusterInfo,
  InventoryInfo,
  MetricInfo,
  NodeInfo,
  ServiceInfo,
} from './types'
import { mockTransport } from './transport/mock'
import { httpTransport } from './transport/http'

export interface Transport {
  get<T>(path: string): Promise<T>
}

const mode = import.meta.env.VITE_API_MODE ?? 'mock'

export const transport: Transport = mode === 'http' ? httpTransport : mockTransport

/**
 * Several components want the same resource — the top bar and the scene both
 * read metrics — and each mounting its own request would double the load on a
 * control plane that cannot afford it. One in-flight promise is shared, and the
 * result is held briefly so a remount does not refetch.
 */
const inflight = new Map<string, { at: number; promise: Promise<unknown> }>()
const TTL_MS = 20_000

const cachedGet = <T,>(path: string): Promise<T> => {
  const hit = inflight.get(path)
  if (hit && Date.now() - hit.at < TTL_MS) return hit.promise as Promise<T>
  const promise = transport.get<T>(path).catch((e: unknown) => {
    // A failure must not be cached, or one blip poisons the next 20 seconds.
    inflight.delete(path)
    throw e
  })
  inflight.set(path, { at: Date.now(), promise })
  return promise
}

export const api: AtlasApi = {
  cluster: () => cachedGet<ClusterInfo>(ENDPOINTS.cluster),
  nodes: () => cachedGet<NodeInfo[]>(ENDPOINTS.nodes),
  services: () => cachedGet<ServiceInfo[]>(ENDPOINTS.services),
  metrics: () => cachedGet<MetricInfo[]>(ENDPOINTS.metrics),
  inventory: () => cachedGet<InventoryInfo>(ENDPOINTS.inventory),
}

export const apiMode = mode
