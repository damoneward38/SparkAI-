# 14 · Testing & Verification

Automated tests live in `/tests/` and execute via Node's native test runner (`npm test` -> `tsx --test tests/*.test.ts`):
- **`tests/unit.test.ts`**: Verifies `scrypt` password hashing, RFC-4180 CSV / JSONL / Parquet validation, PII Luhn & secret detection, license detection, seeded `prepareDataset` split determinism, Stripe HMAC signature verification, and CPU LoRA loss convergence.
- **`tests/api_e2e_security.test.ts`**: Spins up an ephemeral SQLite DB & storage directory, exercises Express HTTP routes end-to-end (admin bootstrap claim + 409 lock, auth, API keys, cross-tenant 403 ownership isolation, RBAC 403 restrictions, PII quarantine -> mask -> prepare -> CPU train -> verify SHA-256 -> evaluate -> deploy -> local inference -> Gemini consent gate -> Dev Test checkout/refund -> Stripe webhook signature validation -> SQLite backup + integrity verification).
