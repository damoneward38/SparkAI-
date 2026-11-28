import crypto from 'node:crypto';
import { getDb } from '../db/connection.ts';
import { writeAuditLog } from '../auth.ts';
import { logEvent } from '../logger.ts';
import type { AuthUser } from '../../types/index.ts';

const VALID_COUPONS: Record<string, number> = {
  SPARK2026: 15,
  EARLYBIRD: 15,
};

export function isDevTestBillingEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') {
    return process.env.ALLOW_DEV_TEST_BILLING === 'true';
  }
  return process.env.ALLOW_DEV_TEST_BILLING !== 'false';
}

export function getBillingConfigStatus() {
  const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
  return {
    stripeConfigured,
    devTestModeAvailable: isDevTestBillingEnabled(),
    plans: [
      { id: 'standard', name: 'Starter Engine License', priceUsd: 310, supportMonthlyUsd: 50 },
      { id: 'enterprise', name: 'Multi-Tenant Cluster', priceUsd: 620, supportMonthlyUsd: 50 },
    ],
  };
}

export function calculateOrderQuote(params: {
  planType: 'standard' | 'enterprise';
  includeSupport: boolean;
  couponCode?: string;
}) {
  const basePriceUsd = params.planType === 'enterprise' ? 620 : 310;
  const supportUsd = params.includeSupport ? 50 : 0;
  const subtotalUsd = basePriceUsd + supportUsd;
  const normalizedCoupon = (params.couponCode || '').trim().toUpperCase();
  const discountPercent = VALID_COUPONS[normalizedCoupon] || 0;
  const discountUsd = Math.round((subtotalUsd * discountPercent) / 100);
  const taxableUsd = subtotalUsd - discountUsd;
  const taxUsd = Math.round(taxableUsd * 0.0825);
  const totalUsd = taxableUsd + taxUsd;
  return {
    basePriceUsd,
    supportUsd,
    subtotalUsd,
    couponApplied: discountPercent > 0 ? normalizedCoupon : null,
    discountPercent,
    discountUsd,
    taxUsd,
    totalUsd,
    totalCents: totalUsd * 100,
  };
}

export async function createStripeCheckoutSession(params: {
  user: AuthUser;
  planType: 'standard' | 'enterprise';
  includeSupport: boolean;
  couponCode?: string;
  companyName?: string;
  billingAddress?: string;
  taxId?: string;
  originUrl: string;
}) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  if (!stripeKey) {
    throw new Error('STRIPE_NOT_CONFIGURED: STRIPE_SECRET_KEY is not set on server.');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(params.originUrl);
  } catch {
    throw new Error('Invalid origin URL for Stripe checkout.');
  }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol)) {
    throw new Error('Invalid origin URL scheme for Stripe checkout.');
  }
  const safeOrigin = parsedOrigin.origin;

  const quote = calculateOrderQuote(params);
  const db = getDb();
  const paymentId = `pay-${crypto.randomUUID().slice(0, 10)}`;
  const invoiceNumber = `INV-${Date.now().toString().slice(-7)}`;
  const now = new Date().toISOString();

  const body = new URLSearchParams();
  body.set('mode', 'payment');
  body.set('success_url', `${safeOrigin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`);
  body.set('cancel_url', `${safeOrigin}/?checkout=cancelled`);
  body.set('customer_email', params.user.email);
  body.set('line_items[0][price_data][currency]', 'usd');
  body.set('line_items[0][price_data][product_data][name]', `SparkAI (${params.planType}) License`);
  body.set('line_items[0][price_data][unit_amount]', String(quote.totalCents));
  body.set('line_items[0][quantity]', '1');
  body.set('metadata[payment_id]', paymentId);
  body.set('metadata[user_id]', params.user.id);
  body.set('metadata[plan_type]', params.planType);

  const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!stripeRes.ok) {
    const errText = await stripeRes.text();
    throw new Error(`Stripe API error (${stripeRes.status}): ${errText.slice(0, 200)}`);
  }

  const session = (await stripeRes.json()) as { id: string; url: string; livemode?: boolean };

  db.prepare(
    `INSERT INTO payments (
      id, user_id, stripe_session_id, mode, plan_type, include_support, coupon_code,
      amount_cents, currency, status, invoice_number, company_name, billing_address, tax_id,
      receipt_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'usd', 'pending', ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    paymentId,
    params.user.id,
    session.id,
    session.livemode ? 'STRIPE_LIVE' : 'STRIPE_TEST',
    params.planType,
    params.includeSupport ? 1 : 0,
    quote.couponApplied,
    quote.totalCents,
    invoiceNumber,
    params.companyName || params.user.organization,
    params.billingAddress || '',
    params.taxId || '',
    JSON.stringify({ quote }),
    now,
    now
  );

  return { checkoutUrl: session.url, sessionId: session.id, paymentId, invoiceNumber, quote };
}

export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  secret: string,
  toleranceSeconds?: number
): boolean {
  if (!signatureHeader || !Buffer.isBuffer(rawBody)) return false;
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const idx = kv.indexOf('=');
      if (idx === -1) return [kv.trim(), ''];
      return [kv.slice(0, idx).trim(), kv.slice(idx + 1).trim()];
    })
  );
  const timestamp = parts.t;
  const sigV1 = parts.v1;
  if (!timestamp || !sigV1 || !/^\d+$/.test(timestamp) || !/^[0-9a-f]{64}$/i.test(sigV1)) {
    return false;
  }

  if (typeof toleranceSeconds === 'number') {
    const tsSec = Number(timestamp);
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > toleranceSeconds) {
      return false;
    }
  }

  const signedPayload = `${timestamp}.${rawBody.toString('utf-8')}`;
  const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  const a = Buffer.from(sigV1, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function handleStripeWebhookEvent(rawBody: Buffer, signatureHeader: string | undefined): { received: boolean; eventType: string } {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new Error('STRIPE_WEBHOOK_SECRET not configured');
  }
  if (!verifyStripeWebhookSignature(rawBody, signatureHeader, secret, 300)) {
    throw new Error('INVALID_SIGNATURE');
  }

  let event: {
    id: string;
    type: string;
    data: { object: { id?: string; metadata?: Record<string, string>; subscription?: string } };
  };
  try {
    event = JSON.parse(rawBody.toString('utf-8'));
  } catch {
    throw new Error('INVALID_PAYLOAD: Malformed webhook JSON');
  }
  if (!event || typeof event.id !== 'string' || typeof event.type !== 'string' || !event.data?.object) {
    throw new Error('INVALID_PAYLOAD: Missing required webhook event fields');
  }

  const db = getDb();
  // Idempotency check
  const existing = db.prepare('SELECT id FROM payments WHERE stripe_event_id = ?').get(event.id);
  if (existing) {
    return { received: true, eventType: event.type };
  }

  if (event.type === 'checkout.session.completed') {
    const sessionObj = event.data.object;
    const sessionId = sessionObj.id;
    const payment = sessionId
      ? (db.prepare('SELECT * FROM payments WHERE stripe_session_id = ?').get(sessionId) as
          | Record<string, unknown>
          | undefined)
      : undefined;

    if (payment && payment.status !== 'paid') {
      const now = new Date().toISOString();
      const licenseKey = `SPARK-VER-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
      const planTier = payment.plan_type === 'enterprise' ? 'enterprise' : 'paid';

      db.exec('BEGIN;');
      try {
        db.prepare(`UPDATE payments SET status = 'paid', stripe_event_id = ?, updated_at = ? WHERE id = ?`).run(
          event.id,
          now,
          String(payment.id)
        );
        db.prepare(
          `INSERT INTO licenses (id, user_id, payment_id, license_key, plan_type, mode, status, issued_at)
           VALUES (?, ?, ?, ?, ?, 'STRIPE_VERIFIED', 'active', ?)`
        ).run(`lic-${crypto.randomUUID().slice(0, 10)}`, String(payment.user_id), String(payment.id), licenseKey, planTier, now);
        db.prepare(`UPDATE users SET plan = ?, license_key = ?, license_mode = 'STRIPE_VERIFIED', updated_at = ? WHERE id = ?`).run(
          planTier,
          licenseKey,
          now,
          String(payment.user_id)
        );
        db.exec('COMMIT;');
      } catch (err) {
        db.exec('ROLLBACK;');
        throw err;
      }
      logEvent('info', 'billing', `Verified Stripe payment ${payment.id}, issued STRIPE_VERIFIED license.`);
    }
  }

  return { received: true, eventType: event.type };
}

export function processDevTestCheckout(params: {
  user: AuthUser;
  planType: 'standard' | 'enterprise';
  includeSupport: boolean;
  couponCode?: string;
  companyName?: string;
  billingAddress?: string;
  taxId?: string;
  requestId?: string;
}) {
  if (!isDevTestBillingEnabled()) {
    throw new Error('FORBIDDEN');
  }

  const quote = calculateOrderQuote(params);
  const db = getDb();
  const paymentId = `pay-dev-${crypto.randomUUID().slice(0, 10)}`;
  const invoiceNumber = `DEV-INV-${Date.now().toString().slice(-7)}`;
  const licenseKey = `SPARK-DEVTEST-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
  const planTier = params.planType === 'enterprise' ? 'enterprise' : 'paid';
  const now = new Date().toISOString();

  db.exec('BEGIN;');
  try {
    db.prepare(
      `INSERT INTO payments (
        id, user_id, mode, plan_type, include_support, coupon_code, amount_cents, currency,
        status, invoice_number, company_name, billing_address, tax_id, receipt_json, created_at, updated_at
      ) VALUES (?, ?, 'DEV_TEST', ?, ?, ?, ?, 'usd', 'paid', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      paymentId,
      params.user.id,
      params.planType,
      params.includeSupport ? 1 : 0,
      quote.couponApplied,
      quote.totalCents,
      invoiceNumber,
      params.companyName || params.user.organization,
      params.billingAddress || 'Local Dev Sandbox',
      params.taxId || '',
      JSON.stringify({ quote, disclaimer: 'DEV TEST MODE — NOT A REAL STRIPE CHARGE' }),
      now,
      now
    );

    if (params.includeSupport) {
      db.prepare(
        `INSERT INTO subscriptions (id, user_id, plan_type, status, current_period_end, created_at, updated_at)
         VALUES (?, ?, 'support_monthly_dev_test', 'active', ?, ?, ?)`
      ).run(
        `sub-dev-${crypto.randomUUID().slice(0, 10)}`,
        params.user.id,
        new Date(Date.now() + 30 * 86400 * 1000).toISOString(),
        now,
        now
      );
    }

    db.prepare(
      `INSERT INTO licenses (id, user_id, payment_id, license_key, plan_type, mode, status, issued_at)
       VALUES (?, ?, ?, ?, ?, 'DEV_TEST', 'active', ?)`
    ).run(`lic-${crypto.randomUUID().slice(0, 10)}`, params.user.id, paymentId, licenseKey, planTier, now);

    db.prepare(`UPDATE users SET plan = ?, license_key = ?, license_mode = 'DEV_TEST', updated_at = ? WHERE id = ?`).run(
      planTier,
      licenseKey,
      now,
      params.user.id
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeAuditLog({
    userId: params.user.id,
    actorEmail: params.user.email,
    action: 'billing_dev_test_checkout',
    resourceType: 'payment',
    resourceId: paymentId,
    outcome: 'success',
    details: { mode: 'DEV_TEST', totalUsd: quote.totalUsd, licenseKeyPrefix: licenseKey.slice(0, 14) },
    requestId: params.requestId,
  });

  return {
    status: 'dev_test_paid',
    mode: 'DEV_TEST' as const,
    disclaimer: 'DEV TEST MODE — Simulated local test transaction. No real payment occurred.',
    paymentId,
    invoiceNumber,
    licenseKey,
    totalPrice: quote.totalUsd,
    quote,
    createdAt: now,
  };
}

export function listBillingHistory(user: AuthUser) {
  const db = getDb();
  const payments =
    user.role === 'admin'
      ? db.prepare('SELECT * FROM payments ORDER BY created_at DESC LIMIT 50').all()
      : db.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').all(user.id);
  const licenses =
    user.role === 'admin'
      ? db.prepare('SELECT * FROM licenses ORDER BY issued_at DESC LIMIT 50').all()
      : db.prepare('SELECT * FROM licenses WHERE user_id = ? ORDER BY issued_at DESC LIMIT 50').all(user.id);
  return { payments, licenses };
}

export function refundPayment(paymentId: string, user: AuthUser, requestId?: string) {
  const db = getDb();
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(paymentId) as Record<string, unknown> | undefined;
  if (!payment) throw new Error('Payment not found');
  if (payment.user_id !== user.id && user.role !== 'admin') throw new Error('FORBIDDEN');

  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.prepare(`UPDATE payments SET status = 'refunded', updated_at = ? WHERE id = ?`).run(now, paymentId);
    db.prepare(`UPDATE licenses SET status = 'refunded', revoked_at = ? WHERE payment_id = ?`).run(now, paymentId);
    db.prepare(`UPDATE users SET plan = 'trial', license_key = NULL, license_mode = NULL, updated_at = ? WHERE id = ?`).run(
      now,
      String(payment.user_id)
    );
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'payment_refunded',
    resourceType: 'payment',
    resourceId: paymentId,
    outcome: 'success',
    requestId,
  });

  return { status: 'refunded', paymentId };
}
