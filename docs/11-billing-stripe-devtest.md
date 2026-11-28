# 11 · Billing, Stripe Webhooks & Dev Test Mode

Implemented in `/src/server/services/billingService.ts`:
- **Server Quote Calculation**: `POST /api/billing/quote` computes plan prices (`$310` Standard, `$620` Enterprise), optional `$50/mo` support add-on, coupons (`SPARK2026`, `EARLYBIRD` = 15% off), and 8.25% tax on the backend.
- **Live Stripe Flow**:
  - `POST /api/billing/checkout-session` creates a real Stripe Checkout session when `STRIPE_SECRET_KEY` is configured (or returns `501 STRIPE_NOT_CONFIGURED`).
  - `POST /api/billing/webhook` inspects raw JSON bytes and verifies `Stripe-Signature` HMAC-SHA256 using `STRIPE_WEBHOOK_SECRET` and idempotency on `stripe_event_id` before issuing `STRIPE_VERIFIED` licenses.
- **Separated Dev Test Sandbox**: `POST /api/billing/dev-test-checkout` is clearly labeled `[DEV TEST MODE]` and issues `DEV_TEST` licenses for local QA when Stripe credentials are absent.
- **Refunds**: `POST /api/billing/payments/:id/refund` marks payments refunded, revokes issued licenses, and resets the user plan to `trial`.
