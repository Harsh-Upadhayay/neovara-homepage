/*
 * The only thing the UI imports.
 *
 * Which transport is behind it is a build-time decision (VITE_API_MODE), so
 * swapping the bundled snapshot for a live in-cluster API is an env var and a
 * deploy — not a refactor.
 */

import { ENDPOINTS } from './types'
import type { AtlasApi, ClusterInfo, MetricInfo, NodeInfo, ServiceInfo } from './types'
import { mockTransport } from './transport/mock'
import { httpTransport } from './transport/http'

export interface Transport {
  get<T>(path: string): Promise<T>
}

const mode = import.meta.env.VITE_API_MODE ?? 'mock'

export const transport: Transport = mode === 'http' ? httpTransport : mockTransport

export const api: AtlasApi = {
  cluster: () => transport.get<ClusterInfo>(ENDPOINTS.cluster),
  nodes: () => transport.get<NodeInfo[]>(ENDPOINTS.nodes),
  services: () => transport.get<ServiceInfo[]>(ENDPOINTS.services),
  metrics: () => transport.get<MetricInfo[]>(ENDPOINTS.metrics),
}

export const apiMode = mode
