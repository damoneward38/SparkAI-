# 03 · Database Schema & Migrations

Migrations are managed in `/src/server/db/migrations.ts` and validated on startup via `/src/server/db/connection.ts`.

## Tables (20 Total)
- `schema_migrations`: Applied migration version tracker.
- **Identity & Access**: `roles`, `users`, `sessions`, `password_resets`, `api_keys`.
- **Datasets & Compliance**: `datasets`, `dataset_versions`, `scan_reports`, `processing_jobs`.
- **Training & Registry**: `training_jobs`, `models`, `model_versions`, `evaluation_runs`.
- **Serving & Telemetry**: `deployments`, `inference_requests`.
- **Billing & Governance**: `payments`, `subscriptions`, `licenses`, `audit_logs`, `system_backups`.

Every mutable domain resource belongs to a `user_id` tenant and enforces cascading foreign keys or audited revocations.
