# 13 · REST API Reference

All routes are mounted under `/api/*` in `/src/server/app.ts` and return JSON errors (`400`, `401`, `403`, `404`, `409`, `501`, `503`).

## Endpoints Summary
- **Health**: `GET /api/health`, `GET /api/health/ready`, `GET /api/health/detailed`
- **Auth & API Keys**:
  - `GET /api/auth/bootstrap-status`, `POST /api/auth/bootstrap-admin`
  - `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
  - `GET /api/auth/me`, `PATCH /api/auth/profile`, `DELETE /api/auth/account`
  - `POST /api/auth/request-reset`, `POST /api/auth/reset-password`
  - `GET /api/auth/api-keys`, `POST /api/auth/api-keys`, `DELETE /api/auth/api-keys/:id`
- **Datasets & Prep**:
  - `GET /api/datasets`, `POST /api/datasets`, `GET /api/datasets/:id`, `DELETE /api/datasets/:id`
  - `GET /api/datasets/templates`, `POST /api/datasets/import-template/:templateId`
  - `POST /api/datasets/:id/scan`, `POST /api/datasets/:id/sanitize`, `POST /api/datasets/:id/release`, `POST /api/datasets/:id/prepare`
- **Training**:
  - `GET /api/training/jobs`, `POST /api/training/jobs`, `GET /api/training/jobs/:id`, `POST /api/training/jobs/:id/cancel`, `POST /api/training/jobs/:id/retry`
- **Models & Deployments**:
  - `GET /api/models`, `GET /api/models/:id`, `GET /api/models/:id/verify`, `GET /api/models/:id/download`, `POST /api/models/:id/archive`
  - `POST /api/models/:id/evaluate`, `GET /api/models/:id/evaluations`
  - `GET /api/deployments`, `POST /api/deployments`, `POST /api/deployments/:id/stop`, `POST /api/deployments/:id/health`
  - `POST /api/models/:id/predict`, `POST /api/models/:id/predict/stream`, `GET /api/inference/history`
- **Billing & Admin**:
  - `GET /api/billing/status`, `POST /api/billing/quote`, `POST /api/billing/checkout-session`, `POST /api/billing/webhook`, `POST /api/billing/dev-test-checkout`, `GET /api/billing/history`, `POST /api/billing/payments/:id/refund`
  - `GET /api/admin/overview`, `PATCH /api/admin/users/:id/role`, `POST /api/admin/backups`, `POST /api/admin/backups/:id/verify`, `POST /api/system/run-diagnostics`
