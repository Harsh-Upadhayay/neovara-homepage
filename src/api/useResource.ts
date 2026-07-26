/*
 * A deliberately small async-resource hook.
 *
 * No data-fetching library: there are four endpoints, all read-only, none
 * paginated. What matters is that loading and error are real states the UI has
 * to render, because one day this will be talking to a cluster that is
 * sometimes down — and a page that only looks right when everything is healthy
 * is not an operations page.
 */

import { useEffect, useRef, useState } from 'react'

export type Resource<T> =
  | { status: 'loading'; data: null; error: null }
  | { status: 'ready'; data: T; error: null }
  | { status: 'error'; data: null; error: string }

export function useResource<T>(fetcher: () => Promise<T>): Resource<T> {
  const [state, setState] = useState<Resource<T>>({ status: 'loading', data: null, error: null })
  // The fetcher is an inline arrow at every call site; keeping it in a ref
  // avoids re-running the effect on every render without lying to the linter
  // about the dependency.
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher

  useEffect(() => {
    let live = true
    fetcherRef
      .current()
      .then((data) => live && setState({ status: 'ready', data, error: null }))
      .catch((e: unknown) =>
        live &&
        setState({
          status: 'error',
          data: null,
          error: e instanceof Error ? e.message : 'unknown failure',
        }),
      )
    return () => {
      live = false
    }
  }, [])

  return state
}
