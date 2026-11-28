# 15 · DevOps & Container Deployment

## Environment Configuration
Copy `.env.example` to `.env` and populate only required keys. Never prefix server secrets with `VITE_`.

## Build & Run Commands
- `npm run lint` — Runs `tsc --noEmit` TypeScript check across client and server.
- `npm test` — Runs unit, security, and end-to-end API integration tests.
- `npm run build` — Produces production static client bundle in `dist/`.
- `npm start` — Starts `tsx server.ts` serving both API and static frontend on `APP_PORT` (default `3000`).

## Docker & CI/CD
- `/Dockerfile` & `/docker-compose.yml` build the containerized Node.js + SQLite full-stack app with persistent `/data/sparkai` volume and an optional `external-ollama` profile.
- `/.github/workflows/ci.yml` executes `npm run lint`, `npm test`, and `npm run build` on push/PR.
- `/backend/` and `/infra/main.tf` contain optional FastAPI & AWS S3 deployment templates.
