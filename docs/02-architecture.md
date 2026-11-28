# 02 · System Architecture

## Active Runtime Stack
- **Client**: Vite 8 + React 19 SPA (`/src/App.tsx`), Three.js WebGL hero (`ThreeHeroScene.tsx`), Tailwind CSS v4.
- **Server**: Express 4 (`/server.ts` mounting `/src/server/app.ts`) serving both `/api/*` endpoints and Vite/static assets on port `3000` with WebSocket HMR disabled (`hmr: false, ws: false`) for clean proxy compatibility.
- **Database**: Native Node 22 `node:sqlite` (`DatabaseSync`) with WAL mode, foreign keys enabled, and idempotent schema migrations verified against a disposable in-memory DB on boot.
- **Storage**: Path-confined object storage under `.sparkai-data/storage` and atomic backups under `.sparkai-data/backups`.

## Companion Deployment Templates
Optional container and cloud templates live in `/Dockerfile`, `/docker-compose.yml`, `/backend/main.py`, and `/infra/main.tf` for organizations migrating onto external Postgres, Redis, Ollama, or AWS ECS/S3.
