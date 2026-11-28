# Security Summary

**Reviewed Files**: 71
**Issues Resolved**: 10

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Cookie Mutation Forgery | `src/server/auth.ts` | 251 | Cookie-authenticated write requests trusted a spoofable forwarded host header and skipped checks when `Origin` was omitted. | High | Fixed | Enforced `Sec-Fetch-Site` validation, strict `Origin` and fallback `Referer` host verification against the server host or `APP_URL`, and blocked cookie mutations lacking origin headers unless marked same-origin. |
| Reset Token Disclosure | `src/server/app.ts` | 477 | `POST /api/auth/request-reset` returned `devResetToken` directly in HTTP responses outside production, allowing unauthenticated password takeover if reachable. | High | Fixed | Removed `devResetToken` from the API response payload and client login UI while keeping hashed single-use token storage and audit logging. |
| Simulated Billing in Production | `src/server/services/billingService.ts` | 12 | Local `DEV_TEST` checkout remained enabled unless explicitly turned off, risking unauthorized license activation in live deployments. | High | Fixed | Changed `isDevTestBillingEnabled()` to fail closed in production (`NODE_ENV === 'production'`) unless `ALLOW_DEV_TEST_BILLING="true"` is explicitly opted in. |
| Webhook Replay Acceptance | `src/server/services/billingService.ts` | 182 | Stripe webhook verification checked the HMAC digest without enforcing a maximum timestamp age. | Medium | Fixed | Added a 300-second timestamp tolerance check in `handleStripeWebhookEvent` alongside strict digit/hex signature parsing and idempotency checks. |
| External Provider SSRF & Leak | `src/server/services/inferenceAndDeploymentService.ts` | 18 | Configured `OLLAMA_BASE_URL` targets were called without scheme, credential, or cloud metadata host restrictions, and raw error details were surfaced. | High | Fixed | Added `validateSafeExternalBaseUrl` to permit only `http:`/`https:` without embedded credentials, block cloud metadata hosts (`169.254.169.254`, `metadata.google.internal`, link-local ranges), and add fetch timeouts. |
| Header Filename Injection | `src/server/app.ts` | 938 | Model download headers interpolated user-chosen model names into `Content-Disposition` without character filtering. | Medium | Fixed | Sanitized `modelName` at training start in `src/server/services/trainingEngine.ts` and restricted `Content-Disposition` filenames in `GET /api/models/:id/download` to `[a-zA-Z0-9._-]`. |
| Admin Bootstrap Race & Re-Claim | `src/server/app.ts` | 265 | Concurrent first-run admin requests could race `COUNT(*)`, passcode checks were not timing-safe, and deleting or demoting the last admin could reopen admin takeover. | High | Fixed | Wrapped admin bootstrap in an atomic `BEGIN IMMEDIATE` SQLite transaction, used SHA-256 constant-time passcode comparison, and blocked deleting or demoting the last admin while other accounts exist. |
| Checkout URL & Host Spoofing | `src/server/app.ts` | 131 | Billing redirect origin construction trusted arbitrary `Host` formats, and client checkout redirected to returned URLs without verifying the domain. | Medium | Fixed | Added `resolveSafeAppOrigin` with strict host validation (`APP_URL` fallback to validated `Host`) and verified `https://*.stripe.com` or same-origin URLs in `src/pages/FullCheckoutPage.tsx`. |
| Request-ID & Error Leakage | `src/server/logger.ts` | 89 | Unvalidated `X-Request-Id` header values were reflected back to callers, all routes accepted 36 MB JSON bodies, and internal server errors returned raw messages in production. | Low | Fixed | Restricted `X-Request-Id` to `/^[a-zA-Z0-9._-]{1,64}$/`, scoped 36 MB payloads solely to `POST /api/datasets` (1 MB elsewhere), added security headers, and masked 500 error details in production. |
| Unbounded Inference & Rule Input | `src/server/services/inferenceAndDeploymentService.ts` | 291 | Inference prompts, system prompts, token counts, temperatures, provider names, and manual PII scan types lacked strict server-side bounds. | Low | Fixed | Clamped temperature (`0.05-2.0`) and `maxTokens` (`1-2048`), capped prompt (`16,000`) and system prompt (`4,000`) lengths, validated provider enums, and whitelisted `enabledTypes` against known PII categories. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Dependency Audit | `package.json`, `bun.lock` | `bun audit` verified 267 packages with zero known vulnerabilities. |
| Client Secret Hygiene | `src/` | Verified no server API keys, webhook secrets, or database credentials exist in browser-bundled code. |
| Password & Token Storage | `src/server/auth.ts` | Passwords use per-user 16-byte random salt with `scryptSync` and `timingSafeEqual`; sessions and `spk_live_` API keys are stored only as SHA-256 hashes. |
| Database Queries | `src/server/db/`, `src/server/services/` | SQL queries use bound parameters (`?`) throughout dataset, training, model, billing, and admin operations. |
| File & Backup Storage | `src/server/storage.ts`, `src/server/services/adminService.ts` | Storage reads/writes canonicalize paths via `path.resolve` inside the storage root and reject path traversal; backups verify SHA-256 digests and `PRAGMA integrity_check`. |
| Dataset PII Compliance Gate | `src/server/services/datasetService.ts`, `src/server/services/trainingEngine.ts` | Datasets with high-severity PII are quarantined, preparation blocks unsanitized datasets, and training blocks datasets lacking Stage 8 approval. |
| Cross-Tenant Authorization | `src/server/app.ts`, `src/server/services/` | Every dataset, training job, model, deployment, and payment mutation verifies resource ownership or explicit `admin` role. |
| Cookie Security & Framing | `src/server/auth.ts`, `src/server/app.ts` | Session cookies emit `HttpOnly`, conditional `Secure; SameSite=None; Partitioned` over HTTPS, and responses omit `X-Powered-By` while preserving iframe preview support. |

## PoC Verification

### Cookie-Only Mutation Forgery (CSRF)
#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Site Request Forgery on Cookie-Authenticated Mutations |
| Impact | High |
| Affected File | `src/server/auth.ts:251` |
| Test Scenario | `PATCH /api/auth/profile` sent with a valid `sparkai_session` cookie, no `Authorization` header, and either `Origin: https://evil.example` or omitted `Origin`/`Referer` |

#### How It Was Fixed
`requireAuth` evaluates `Sec-Fetch-Site`, validates `Origin` against allowed server hosts (`req.get('host')` and valid `APP_URL`), falls back to validating `Referer` if `Origin` is absent, and rejects cookie-only mutations missing both headers unless `Sec-Fetch-Site: same-origin` is present.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `PATCH /api/auth/profile` arrives with cookie auth and `Origin: https://evil.example` | Enters `requireAuth` (`src/server/auth.ts:244`) |
| 2 | `usedCookieOnly` evaluates `true`; `resolveAllowedOriginHosts(req)` contains only `127.0.0.1:<port>` | Host allowlist prepared (`src/server/auth.ts:261`) |
| 3 | `new URL(origin).host.toLowerCase()` (`evil.example`) fails `!allowedHosts.has(originHost)` | **Blocked with HTTP 403** (`src/server/auth.ts:268-270`) |

#### Conclusion
**Fix Verified** - Cross-origin or origin-less cookie mutations are rejected before any user or workspace state changes.

---

### Unauthenticated Password Reset Token Disclosure
#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Token Exposure in API Response |
| Impact | High |
| Affected File | `src/server/app.ts:477` |
| Test Scenario | `POST /api/auth/request-reset` for `alice@tenant.test` with no authentication |

#### How It Was Fixed
Removed `devResetToken` from the HTTP JSON response of `POST /api/auth/request-reset` and removed client-side auto-fill logic from `src/pages/FullLoginPage.tsx`, leaving only the hashed token persisted server-side and recorded in audit logs.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/auth/request-reset` receives `{ email: 'alice@tenant.test' }` | Enters handler (`src/server/app.ts:477`) |
| 2 | Server hashes generated `rst_*` token with SHA-256 and stores digest in `password_resets` | Raw token never leaves server (`src/server/app.ts:495`) |
| 3 | Response returns only `{ status: 'ok', message: ... }` | **Handled Safely (`devResetToken === undefined`)** (`src/server/app.ts:510-513`) |

#### Conclusion
**Fix Verified** - Attackers can no longer retrieve valid password reset tokens directly from HTTP responses.

---

### Simulated Dev-Test Billing Bypass in Production
#### Summary
| Field | Value |
|---|---|
| Issue Type | Improper Production Guard on Sandbox Billing Endpoint |
| Impact | High |
| Affected File | `src/server/services/billingService.ts:12` |
| Test Scenario | `processDevTestCheckout` / `isDevTestBillingEnabled()` evaluated with `NODE_ENV=production` and unset `ALLOW_DEV_TEST_BILLING` |

#### How It Was Fixed
`isDevTestBillingEnabled()` fails closed when `NODE_ENV === 'production'`, returning `false` unless `ALLOW_DEV_TEST_BILLING === 'true'` is explicitly set, causing `processDevTestCheckout` to throw `FORBIDDEN` (HTTP 403).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/billing/dev-test-checkout` invokes `processDevTestCheckout` | Enters billing service (`src/server/services/billingService.ts:255`) |
| 2 | `isDevTestBillingEnabled()` inspects `process.env.NODE_ENV === 'production'` and `ALLOW_DEV_TEST_BILLING` | Returns `false` (`src/server/services/billingService.ts:13-15`) |
| 3 | Throws `Error('FORBIDDEN')`, mapped by `handleRouteError` to HTTP 403 | **Blocked with HTTP 403** (`src/server/services/billingService.ts:265-267`) |

#### Conclusion
**Fix Verified** - Simulated test checkouts cannot grant paid licenses in production environments unless explicitly enabled.

---

### Stripe Webhook Signature Replay Window
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Timestamp Freshness Validation on Signed Webhook |
| Impact | Medium |
| Affected File | `src/server/services/billingService.ts:187` |
| Test Scenario | `verifyStripeWebhookSignature` called with valid HMAC digest for expired timestamp `1700000000` and `toleranceSeconds = 300` |

#### How It Was Fixed
Added optional timestamp age validation (`Math.abs(nowSec - tsSec) > toleranceSeconds`) and strict regex format checks for `t` and 64-character hex `v1` in `verifyStripeWebhookSignature`, enforced at 300 seconds in `handleStripeWebhookEvent`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Webhook payload arrives with `stripe-signature: t=1700000000,v1=<valid_hmac>` | Enters `handleStripeWebhookEvent` (`src/server/services/billingService.ts:182`) |
| 2 | Calls `verifyStripeWebhookSignature(rawBody, signatureHeader, secret, 300)` | Enters verifier (`src/server/services/billingService.ts:146`) |
| 3 | `Math.abs(nowSec - tsSec) > 300` triggers early return `false`; caller throws `INVALID_SIGNATURE` | **Blocked with HTTP 400** (`src/server/services/billingService.ts:169-171`) |

#### Conclusion
**Fix Verified** - Replayed historical Stripe webhook requests older than five minutes are rejected even with a matching HMAC digest.

---

### External Provider URL SSRF & Credential Exposure
#### Summary
| Field | Value |
|---|---|
| Issue Type | Server-Side Request Forgery & Upstream URL Leakage |
| Impact | High |
| Affected File | `src/server/services/inferenceAndDeploymentService.ts:18` |
| Test Scenario | `validateSafeExternalBaseUrl` tested with `http://169.254.169.254/latest/meta-data/`, `ftp://localhost:21`, and `http://admin:secret@localhost:11434` |

#### How It Was Fixed
Added `validateSafeExternalBaseUrl` to permit only `http:` or `https:` URLs without embedded credentials, reject cloud metadata hostnames and `169.254.*` link-local ranges, return normalized `.origin` without userinfo, and apply a 15-second abort timeout to generation calls.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious or misconfigured `OLLAMA_BASE_URL` reaches `validateSafeExternalBaseUrl` | URL parsed (`src/server/services/inferenceAndDeploymentService.ts:18-24`) |
| 2 | Protocol (`ftp:`), embedded `username`/`password`, or host (`169.254.169.254`) fails validation checks | Throws validation error (`src/server/services/inferenceAndDeploymentService.ts:25-34`) |
| 3 | Execution aborts before `fetch(...)` is invoked | **Blocked Before Network Request** |

#### Conclusion
**Fix Verified** - Cloud metadata SSRF targets, non-HTTP schemes, and credential-bearing URLs cannot be probed or leaked by provider checks.

---

### Content-Disposition Header Filename Injection
#### Summary
| Field | Value |
|---|---|
| Issue Type | HTTP Response Header Injection |
| Impact | Medium |
| Affected File | `src/server/app.ts:941` |
| Test Scenario | Model created with `modelName: 'evil";filename="x.exe'` downloaded via `GET /api/models/:id/download` |

#### How It Was Fixed
Sanitized `modelName` to `[a-zA-Z0-9._-]` (max 80 chars) inside `startTrainingJob`, and enforced an identical strict character allowlist on `safeName` before setting the `Content-Disposition` header in `GET /api/models/:id/download`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `POST /api/training/jobs` receives `modelName: 'evil";filename="x.exe'` | Sanitized in `startTrainingJob` (`src/server/services/trainingEngine.ts:330`) |
| 2 | `GET /api/models/:id/download` strips any non-`[a-zA-Z0-9._-]` characters from `model.name` | Produces `evil--filename--x.exe` (`src/server/app.ts:941`) |
| 3 | Emits `attachment; filename="evil--filename--x.exe_adapter_weights.json"` | **Handled Safely (No Header Break)** (`src/server/app.ts:943`) |

#### Conclusion
**Fix Verified** - Special characters and quotes in model names cannot break out of or alter `Content-Disposition` download headers.

---

### Admin Bootstrap Race Condition & Last-Admin Lockout
#### Summary
| Field | Value |
|---|---|
| Issue Type | Race Condition & Privilege Re-Bootstrap Risk |
| Impact | High |
| Affected File | `src/server/app.ts:265` |
| Test Scenario | Attempting to demote (`PATCH /api/admin/users/:id/role`) or delete (`DELETE /api/auth/account`) the sole administrator while other accounts exist, or racing `bootstrap-admin` |

#### How It Was Fixed
Wrapped the admin check and insert inside `BEGIN IMMEDIATE` in SQLite, enforced constant-time passcode comparison via `safeTimingEqualStrings`, and added checks returning HTTP 409 when demoting or deleting the last remaining admin.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Sole admin sends `PATCH /api/admin/users/:id/role` (`role: 'user'`) or `DELETE /api/auth/account` | Enters guard (`src/server/app.ts:456`, `src/server/app.ts:1227`) |
| 2 | Database query checks `COUNT(*) FROM users WHERE role = 'admin'` | Finds `adminCnt <= 1` (`src/server/app.ts:457`, `src/server/app.ts:1228`) |
| 3 | Request terminates before mutating `users` row | **Blocked with HTTP 409** |

#### Conclusion
**Fix Verified** - Concurrent bootstrap claims cannot create duplicate root admins, and removing the last admin cannot silently re-open first-run setup.

---

### Host Origin Spoofing & Checkout Redirect Validation
#### Summary
| Field | Value |
|---|---|
| Issue Type | Unvalidated Redirect Origin Construction |
| Impact | Medium |
| Affected File | `src/server/app.ts:131`, `src/pages/FullCheckoutPage.tsx:133` |
| Test Scenario | `POST /api/billing/checkout-session` with malformed `Host` header or client receiving a non-Stripe external `checkoutUrl` |

#### How It Was Fixed
Added `resolveSafeAppOrigin` validating `APP_URL` and rejecting `Host` values not matching `/^[a-zA-Z0-9.-]+(:\d{1,5})?$/`, plus client verification requiring `https://checkout.stripe.com` / `https://*.stripe.com` or `window.location.origin` before navigating.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Server builds Stripe return origin via `resolveSafeAppOrigin(req)` | Validates `APP_URL` or `Host` regex (`src/server/app.ts:131-148`) |
| 2 | Client receives `checkoutUrl` and parses `new URL(res.checkoutUrl)` | Checks `https:` Stripe host or same-origin (`src/pages/FullCheckoutPage.tsx:133-139`) |
| 3 | Any unverified URL throws and displays an inline error instead of navigating | **Handled Safely** (`src/pages/FullCheckoutPage.tsx:140-143`) |

#### Conclusion
**Fix Verified** - Neither server callback URL generation nor client checkout redirects accept arbitrary unverified hosts.

---

### Request-ID Reflection & Production Error Detail Masking
#### Summary
| Field | Value |
|---|---|
| Issue Type | Untrusted Header Reflection & Information Exposure |
| Impact | Low |
| Affected File | `src/server/logger.ts:89`, `src/server/app.ts:120` |
| Test Scenario | `GET /api/health` sent with `X-Request-Id: bad<script>alert(1)</script>!` |

#### How It Was Fixed
`requestIdMiddleware` validates incoming `X-Request-Id` values against `/^[a-zA-Z0-9._-]{1,64}$/` and generates a fresh UUID prefix on mismatch; `app.ts` adds defensive headers (`X-Content-Type-Options`, `Cache-Control: no-store` on `/api/*`), disables `X-Powered-By`, limits general JSON bodies to 1 MB, and masks 500 error strings in production.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `GET /api/health` arrives with untrusted `X-Request-Id` header | Enters `requestIdMiddleware` (`src/server/logger.ts:89`) |
| 2 | Regex `/^[a-zA-Z0-9._-]{1,64}$/` fails on `<`, `>`, `(`, `)`, `!` | Generates random UUID prefix (`src/server/logger.ts:91-94`) |
| 3 | Response returns clean `X-Request-Id` along with `X-Content-Type-Options: nosniff` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Untrusted request IDs are replaced before echoing or logging, and internal error details stay server-side in production.

---

### Inference Prompt Bounds & Provider/Rule Allowlists
#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Input Bounds & Enum Validation |
| Impact | Low |
| Affected File | `src/server/services/inferenceAndDeploymentService.ts:291`, `src/server/app.ts:700` |
| Test Scenario | `POST /api/models/:id/predict` with `provider: 'unknown-provider'` or a 16,005-character prompt |

#### How It Was Fixed
Enforced `['local-lora', 'ollama', 'gemini']` enum checks on both predict and streaming endpoints, capped prompt (`16,000`) and system prompt (`4,000`) sizes, clamped `temperature` and `maxTokens`, and filtered `enabledTypes` against `ALLOWED_PII_TYPES`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Predict call supplies `provider: 'unknown-provider'` or oversized prompt | Enters route / `runIsolatedInference` (`src/server/app.ts:1058`, `src/server/services/inferenceAndDeploymentService.ts:294`) |
| 2 | Allowlist check or `prompt.length > 16_000` triggers validation error | Throws / returns error (`src/server/app.ts:1059-1061`, `src/server/services/inferenceAndDeploymentService.ts:294`) |
| 3 | Handler maps validation error to HTTP 400 prior to inference or DB persistence | **Blocked with HTTP 400** |

#### Conclusion
**Fix Verified** - Oversized inference inputs, invalid providers, and arbitrary scan rule strings are rejected cleanly before processing.
