# 04 · Authentication & Role-Based Access Control (RBAC)

Implemented in `/src/server/auth.ts`:
- **Password Hashing**: `crypto.scryptSync` with 16-byte random salt and `crypto.timingSafeEqual`.
- **Token Hygiene**: Session cookies and `spk_live_*` API keys are stored strictly as SHA-256 hashes; raw API secrets are returned once upon creation.
- **Cookies & Origin Protection**: Sets `HttpOnly; Path=/; Max-Age=604800` (with `Secure; SameSite=None; Partitioned` over HTTPS and `SameSite=Lax` over HTTP). Mutating cookie-authenticated requests check matching `Origin`/`Host`.
- **First-Run Admin Claim**: When `users` has zero `admin` rows, `/api/auth/bootstrap-admin` permits creating the primary admin account (optionally gated by `SPARKAI_ADMIN_PASSCODE`). Subsequent calls return `409 Conflict`.
- **Roles**: `admin`, `enterprise`, `ml_engineer`, `compliance_auditor`, `user`. Ownership checks (`assertOwnership`) enforce strict tenant isolation (`403 Forbidden`).
