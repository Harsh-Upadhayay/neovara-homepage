# neovara-homepage — dev-only stage. No production stage yet (see README's
# "Deploying" section for the intended nginx/digest-pinned shape later).
#
# No COPY, no npm ci: the Deployment mounts the workspace PVC over /app,
# which would shadow anything baked here anyway. node_modules lives on that
# PVC next to the checkout (npm install from the devbox, once) — the same
# shape as a local dev machine.
FROM node:22 AS dev
WORKDIR /app
CMD ["npm", "run", "dev"]
