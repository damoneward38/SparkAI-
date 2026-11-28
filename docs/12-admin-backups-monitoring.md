# 12 · Admin Operations, Backups & Monitoring

Implemented in `/src/server/services/adminService.ts` and `/src/server/logger.ts`:
- **Public & Detailed Health**: `GET /api/health`, `GET /api/health/ready`, and authenticated `GET /api/health/detailed` report live DB latency, host RAM/disk (`fs.statfsSync`), job counts, 24h error count, and an honest service matrix (`HEALTHY` / `DEGRADED` / `NOT CONFIGURED` / `NOT AVAILABLE`).
- **Role Management**: Admins can inspect users and update RBAC roles via `PATCH /api/admin/users/:id/role` (logged to `audit_logs`).
- **Atomic Backups**: `POST /api/admin/backups` runs SQLite `VACUUM INTO` to write a consistent standalone database snapshot and records its SHA-256 hash.
- **Backup Integrity Verification**: `POST /api/admin/backups/:id/verify` validates the snapshot SHA-256 and runs `PRAGMA integrity_check` read-only on the backup file.
- **Redacted Logging**: Structured logger redacts tokens, passwords, and Stripe/Gemini secrets before storing in the in-memory ring buffer.
