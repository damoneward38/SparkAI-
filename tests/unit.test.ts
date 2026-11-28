import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from '../src/server/auth.ts';
import {
  inspectLicenseContent,
  parseCsvRecords,
  parseJsonlRecords,
  scanRowsForPII,
} from '../src/server/services/datasetService.ts';
import {
  calculateOrderQuote,
  isDevTestBillingEnabled,
  verifyStripeWebhookSignature,
} from '../src/server/services/billingService.ts';
import { validateSafeExternalBaseUrl } from '../src/server/services/inferenceAndDeploymentService.ts';
import { resolveSafeStoragePath } from '../src/server/storage.ts';

test('scrypt password hashing verifies matching password and rejects wrong password', () => {
  const hash = hashPassword('CorrectHorseBattery99');
  assert.ok(hash.startsWith('scrypt$'));
  assert.equal(verifyPassword('CorrectHorseBattery99', hash), true);
  assert.equal(verifyPassword('WrongPassword', hash), false);
});

test('RFC-4180 CSV parser handles quoted fields, escaped quotes, and detects malformed rows', () => {
  const csv = [
    'prompt,completion,note',
    '"Hello, ""world""","Reply line 1",ok',
    'Simple prompt,Simple reply,ok',
    'Broken row only two cols',
  ].join('\n');
  const parsed = parseCsvRecords(csv);
  assert.deepEqual(parsed.columns, ['prompt', 'completion', 'note']);
  assert.equal(parsed.rows.length, 3);
  assert.equal(parsed.rows[0].prompt, 'Hello, "world"');
  assert.equal(parsed.malformedRows, 1);
});

test('JSONL parser extracts union columns and tracks invalid JSON lines', () => {
  const jsonl = [
    JSON.stringify({ prompt: 'p1', completion: 'c1' }),
    '{broken json',
    JSON.stringify({ prompt: 'p2', completion: 'c2', tag: 'sec' }),
  ].join('\n');
  const parsed = parseJsonlRecords(jsonl);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.malformedRows, 1);
  assert.ok(parsed.columns.includes('tag'));
});

test('PII & secret scanner detects email, SSN, API key, and Luhn credit card with redacted previews', () => {
  const rows = [
    {
      text: 'Contact alice@example.com, SSN 123-45-6789, key sk-live-abcdef1234567890abcdef, card 4111111111111111',
    },
  ];
  const findings = scanRowsForPII(rows);
  const types = new Set(findings.map((f) => f.type));
  assert.ok(types.has('email'));
  assert.ok(types.has('ssn'));
  assert.ok(types.has('api_key'));
  assert.ok(types.has('credit_card'));
  // Raw sensitive full strings must never appear in valuePreview
  for (const f of findings) {
    assert.ok(!f.valuePreview.includes('123-45-6789'));
    assert.ok(!f.valuePreview.includes('sk-live-abcdef1234567890abcdef'));
    assert.ok(!f.valuePreview.includes('4111111111111111'));
  }
});

test('license compliance inspector distinguishes GPL warning, MIT compliant, and UNKNOWN', () => {
  const gpl = inspectLicenseContent('{"license":"GPL-3.0-only"}');
  assert.equal(gpl.isCopyleft, true);
  assert.equal(gpl.complianceStatus, 'warning');

  const mit = inspectLicenseContent('SPDX-License-Identifier: MIT');
  assert.equal(mit.complianceStatus, 'compliant');

  const unk = inspectLicenseContent('just plain dataset text with no license notice');
  assert.equal(unk.detected, false);
  assert.equal(unk.complianceStatus, 'unknown');
});

test('billing quote calculator applies coupon discounts and support fees deterministically', () => {
  const q1 = calculateOrderQuote({ planType: 'standard', includeSupport: false });
  assert.equal(q1.basePriceUsd, 310);
  assert.equal(q1.discountUsd, 0);

  const q2 = calculateOrderQuote({ planType: 'enterprise', includeSupport: true, couponCode: 'SPARK2026' });
  assert.equal(q2.basePriceUsd, 620);
  assert.equal(q2.supportUsd, 50);
  assert.equal(q2.discountPercent, 15);
  assert.ok(q2.discountUsd > 0);
});

test('Stripe webhook HMAC signature verification rejects forged/expired signatures and accepts valid recent signatures', () => {
  const secret = 'whsec_test_secret_12345';
  const body = Buffer.from(JSON.stringify({ id: 'evt_1', type: 'checkout.session.completed' }), 'utf-8');
  const staleTs = '1700000000';
  const validStaleSig = crypto.createHmac('sha256', secret).update(`${staleTs}.${body.toString('utf-8')}`).digest('hex');

  assert.equal(verifyStripeWebhookSignature(body, `t=${staleTs},v1=${validStaleSig}`, secret), true);
  assert.equal(verifyStripeWebhookSignature(body, `t=${staleTs},v1=${validStaleSig}`, secret, 300), false);

  const freshTs = String(Math.floor(Date.now() / 1000));
  const validFreshSig = crypto.createHmac('sha256', secret).update(`${freshTs}.${body.toString('utf-8')}`).digest('hex');
  assert.equal(verifyStripeWebhookSignature(body, `t=${freshTs},v1=${validFreshSig}`, secret, 300), true);

  assert.equal(verifyStripeWebhookSignature(body, `t=${freshTs},v1=${'0'.repeat(64)}`, secret, 300), false);
  assert.equal(verifyStripeWebhookSignature(body, undefined, secret, 300), false);
});

test('external provider URL validator blocks SSRF metadata endpoints, non-HTTP schemes, and embedded credentials', () => {
  assert.equal(validateSafeExternalBaseUrl('http://localhost:11434/api/tags'), 'http://localhost:11434');
  assert.equal(validateSafeExternalBaseUrl('https://ollama.internal:11434'), 'https://ollama.internal:11434');
  assert.throws(() => validateSafeExternalBaseUrl('http://169.254.169.254/latest/meta-data/'), /metadata/i);
  assert.throws(() => validateSafeExternalBaseUrl('http://metadata.google.internal/computeMetadata/v1/'), /metadata/i);
  assert.throws(() => validateSafeExternalBaseUrl('ftp://localhost:21'), /http or https/i);
  assert.throws(() => validateSafeExternalBaseUrl('http://admin:secret@localhost:11434'), /credentials/i);
});

test('dev-test billing fails closed in production unless explicitly enabled', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevAllow = process.env.ALLOW_DEV_TEST_BILLING;
  try {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_DEV_TEST_BILLING;
    assert.equal(isDevTestBillingEnabled(), false);

    process.env.ALLOW_DEV_TEST_BILLING = 'false';
    assert.equal(isDevTestBillingEnabled(), false);

    process.env.ALLOW_DEV_TEST_BILLING = 'true';
    assert.equal(isDevTestBillingEnabled(), true);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevAllow === undefined) delete process.env.ALLOW_DEV_TEST_BILLING;
    else process.env.ALLOW_DEV_TEST_BILLING = prevAllow;
  }
});

test('storage path guard rejects directory traversal attempts', () => {
  assert.throws(() => resolveSafeStoragePath('../../etc/passwd'), /traversal/i);
});
