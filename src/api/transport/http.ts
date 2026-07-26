/*
 * HTTP transport — unused today, and that is fine.
 *
 * When the read-only status API is running in the cluster, set
 * VITE_API_MODE=http and VITE_API_BASE to its address. Nothing else changes:
 * no component imports a transport directly.
 */

const base = (import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '')

export const httpTransport = {
  async get<T>(path: string): Promise<T> {
    const res = await fetch(`${base}${path}`, {
      headers: { accept: 'application/json' },
      // The eventual API is read-only and unauthenticated on the tailnet only.
      credentials: 'omit',
    })
    if (!res.ok) throw new Error(`${path} — ${res.status} ${res.statusText}`)
    return (await res.json()) as T
  },
}
