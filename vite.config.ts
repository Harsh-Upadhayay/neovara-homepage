import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // three + fiber + drei dominate the bundle. Splitting them keeps the
    // document shell and the overlay UI cacheable across scene changes.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three'
          if (id.includes('@react-three')) return 'r3f'
          return undefined
        },
      },
    },
    chunkSizeWarningLimit: 1200,
  },
  server: {
    port: 5173,
    // Vite defaults to binding localhost only. Inside a k8s pod the Service
    // and probes reach the container over its pod IP, not loopback, so
    // without this the pod is "Running" but every connection is refused.
    host: true,
    // Vite 5's DNS-rebinding guard 403s any Host header not in this list
    // ("Blocked request. This host is not allowed") -- set by the Deployment
    // to the *.in.neovara.uk dev hostname.
    allowedHosts: process.env.VITE_ALLOWED_HOSTS?.split(',') ?? undefined,
  },
})
