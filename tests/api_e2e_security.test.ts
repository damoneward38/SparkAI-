import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

// Isolate SQLite DB and storage into a disposable temp directory for E2E verification
const testTmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sparkai-e2e-'));
process.env.SPARKAI_DATA_DIR = testTmpRoot;
process.env.DATABASE_PATH = path.join(testTmpRoot, 'test-sparkai.db');
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_e2e_test_999';
process.env.ALLOW_DEV_TEST_BILLING = 'true';

import { createApiApp } from '../src/server/app.ts';
import { closeDb, getDb } from '../src/server/db/connection.ts';

let baseUrl = '';
let server: ReturnType<ReturnType<typeof createApiApp>['listen']>;

test.before(async () => {
  const app = createApiApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(() => {
  server?.close();
  closeDb();
  fs.rmSync(testTmpRoot, { recursive: true, force: true });
});

async function apiJson(
  endpoint: string,
  opts: RequestInit & { token?: string } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((opts.headers as Record<string, string>) || {}),
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  const resp = await fetch(`${baseUrl}${endpoint}`, {
    ...opts,
    headers,
  });
  const text = await resp.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: resp.status, data };
}

test('Full E2E Lifecycle: Bootstrap Admin, Auth/RBAC, PII Gate, Prep Splits, CPU LoRA Training, Eval, Deployment, Inference, Dev-Test Billing & Stripe Webhook, SQLite Backups', async () => {
  // 1. Health check
  const health = await apiJson('/api/health/ready');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  // 2. First-run admin bootstrap claim + lock after claim
  const bootStatus1 = await apiJson('/api/auth/bootstrap-status');
  assert.equal(bootStatus1.data.needsAdminSetup, true);

  const bootAdmin = await apiJson('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify({
      email: 'admin@sparkai.test',
      password: 'AdminPassword123!',
      name: 'Root Admin',
      organization: 'SparkAI Core',
    }),
  });
  assert.equal(bootAdmin.status, 201);
  const adminToken = bootAdmin.data.token as string;
  assert.ok(adminToken);

  const bootRepeat = await apiJson('/api/auth/bootstrap-admin', {
    method: 'POST',
    body: JSON.stringify({
      email: 'hijack@sparkai.test',
      password: 'Password1234!',
    }),
  });
  assert.equal(bootRepeat.status, 409);

  // 3. Register User A & User B, test invalid login 401 and API keys
  const regA = await apiJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'alice@tenant.test',
      password: 'AlicePassword123!',
      name: 'Alice ML',
      organization: 'Alice Corp',
    }),
  });
  assert.equal(regA.status, 201);
  const aliceToken = regA.data.token as string;

  const regB = await apiJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      email: 'bob@tenant.test',
      password: 'BobPassword123!',
      name: 'Bob Sec',
      organization: 'Bob Corp',
    }),
  });
  assert.equal(regB.status, 201);
  const bobToken = regB.data.token as string;

  const badLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'alice@tenant.test', password: 'WrongPassword!' }),
  });
  assert.equal(badLogin.status, 401);

  // Create API key & verify Bearer spk_live_* works
  const createKey = await apiJson('/api/auth/api-keys', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ name: 'CI Pipeline Key' }),
  });
  assert.equal(createKey.status, 201);
  const rawApiKey = createKey.data.key.rawSecretOnce as string;
  assert.ok(rawApiKey.startsWith('spk_live_'));

  const meViaKey = await apiJson('/api/auth/me', { token: rawApiKey });
  assert.equal(meViaKey.status, 200);
  assert.equal(meViaKey.data.user.email, 'alice@tenant.test');

  // 4. Upload CSV dataset containing high-severity PII -> quarantined -> cannot prepare until sanitized
  const csvWithPii = [
    'prompt,completion,contact',
    '"How do I rotate leaked key sk-live-secret998877665544?","Revoke old key and issue a new key.",alice@acme.org',
    '"What is SSN check 123-45-6789?","Redact tax IDs automatically before training.",bob@acme.org',
    '"How to enable TLS on ingress?","Bind TLS certificate in Kubernetes Ingress controller.",ops@acme.org',
    '"How to check disk free space?","Inspect /api/health/detailed disk metrics.",ops@acme.org',
    '"How to configure OIDC SSO?","Set JWKS URL and audience in identity provider settings.",iam@acme.org',
    '"How to back up SQLite safely?","Trigger VACUUM INTO backup in admin dashboard.",db@acme.org',
  ].join('\n');

  const uploadRes = await apiJson('/api/datasets', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      name: 'support_corpus.csv',
      format: 'csv',
      content: csvWithPii,
      declaredLicense: 'Apache-2.0',
    }),
  });
  assert.equal(uploadRes.status, 201);
  const dsId = uploadRes.data.dataset.id as string;
  assert.equal(uploadRes.data.dataset.status, 'quarantined');

  // Cross-tenant isolation check: Bob must receive 403 accessing Alice's dataset
  const bobGetDs = await apiJson(`/api/datasets/${dsId}`, { token: bobToken });
  assert.equal(bobGetDs.status, 403);
  const bobDelDs = await apiJson(`/api/datasets/${dsId}`, { method: 'DELETE', token: bobToken });
  assert.equal(bobDelDs.status, 403);

  // Attempt prepare while quarantined -> must reject with 400
  const prepBlocked = await apiJson(`/api/datasets/${dsId}/prepare`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ trainRatio: 0.7, valRatio: 0.15, testRatio: 0.15, seed: 42 }),
  });
  assert.equal(prepBlocked.status, 400);

  // Sanitize (mask PII) -> preserves raw v1 and unlocks prep
  const sanitized = await apiJson(`/api/datasets/${dsId}/sanitize`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ mode: 'mask' }),
  });
  assert.equal(sanitized.status, 200);
  assert.equal(sanitized.data.dataset.sanitized, true);

  // Prepare deterministic splits
  const prepOk = await apiJson(`/api/datasets/${dsId}/prepare`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      deduplicate: true,
      normalizeWhitespace: true,
      trainRatio: 0.65,
      valRatio: 0.2,
      testRatio: 0.15,
      seed: 42,
    }),
  });
  assert.equal(prepOk.status, 200);
  assert.ok(prepOk.data.version.splitSummary.trainCount >= 1);

  // Re-validate dataset schema (Stage 2-3)
  const valRes = await apiJson(`/api/datasets/${dsId}/validate`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(valRes.status, 200);

  // Stage 8 Enforcement: training MUST reject 400 before explicit Dataset Approval
  const trainBlocked = await apiJson('/api/training/jobs', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      datasetId: dsId,
      modelName: 'should-block-unapproved',
    }),
  });
  assert.equal(trainBlocked.status, 400);

  // Explicit Stage 8 Dataset Approval -> unlocks training
  const approveRes = await apiJson(`/api/datasets/${dsId}/approve`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ approved: true, notes: 'Verified in E2E' }),
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.dataset.approvedForTraining, true);

  const pipeStatus = await apiJson(`/api/datasets/${dsId}/pipeline-status`, {
    token: aliceToken,
  });
  assert.equal(pipeStatus.status, 200);
  assert.equal(pipeStatus.data.stages.length, 14);

  // 5. Launch real CPU LoRA Training Job & poll to completion
  const trainStart = await apiJson('/api/training/jobs', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      datasetId: dsId,
      modelName: 'alice-support-lora-e2e',
      baseModel: 'spark-cpu-lora-1m',
      rank: 4,
      alpha: 8,
      epochs: 4,
      learningRate: 0.02,
      batchSize: 2,
    }),
  });
  assert.equal(trainStart.status, 202);
  const jobId = trainStart.data.job_id as string;

  let finalJob: any = null;
  for (let i = 0; i < 40; i++) {
    const poll = await apiJson(`/api/training/jobs/${jobId}`, { token: aliceToken });
    assert.equal(poll.status, 200);
    if (poll.data.job.status === 'completed' || poll.data.job.status === 'failed') {
      finalJob = poll.data.job;
      break;
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  assert.ok(finalJob, 'Training job finished within timeout');
  assert.equal(finalJob.status, 'completed');
  assert.ok(finalJob.modelId);
  assert.ok(finalJob.lossHistory.length >= 2);
  assert.equal(finalJob.hardwareTelemetry.gpuAvailable, false);
  const modelId = finalJob.modelId as string;

  // 6. Verify SHA-256 on disk, evaluate, deploy, check health, run isolated inference
  const verifyRes = await apiJson(`/api/models/${modelId}/verify`, { token: aliceToken });
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.verified, true);
  assert.equal(verifyRes.data.fileExists, true);

  const evalRes = await apiJson(`/api/models/${modelId}/evaluate`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(evalRes.status, 200);
  assert.equal(typeof evalRes.data.metrics.valLoss, 'number');
  assert.match(evalRes.data.metrics.mmluDelta, /NOT CALCULATED/i);

  // Deploy model locally
  const depRes = await apiJson('/api/deployments', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ modelId, runtimeBackend: 'local-lora' }),
  });
  assert.equal(depRes.status, 201);
  assert.equal(depRes.data.deployment.status, 'ACTIVE');
  const depId = depRes.data.deployment.id as string;

  const depHealth = await apiJson(`/api/deployments/${depId}/health`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(depHealth.status, 200);
  assert.equal(depHealth.data.deployment.healthStatus, 'HEALTHY');

  // Local LoRA inference succeeds
  const inferOk = await apiJson(`/api/models/${modelId}/predict`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      prompt: 'How do I enable TLS on ingress?',
      provider: 'local-lora',
    }),
  });
  assert.equal(inferOk.status, 200);
  assert.equal(inferOk.data.provider, 'local-lora');
  assert.match(inferOk.data.response, /Local LoRA Weights/);

  // External Gemini without authorizeExternalProvider must fail 400
  const geminiBlocked = await apiJson(`/api/models/${modelId}/predict`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      prompt: 'test',
      provider: 'gemini',
      authorizeExternalProvider: false,
    }),
  });
  assert.equal(geminiBlocked.status, 400);

  // Bob cannot predict on Alice's model (403)
  const bobPredict = await apiJson(`/api/models/${modelId}/predict`, {
    method: 'POST',
    token: bobToken,
    body: JSON.stringify({ prompt: 'steal weights', provider: 'local-lora' }),
  });
  assert.equal(bobPredict.status, 403);

  // Model Version History, Snapshot Rollback & Activate/Deactivate Lifecycle
  const versRes = await apiJson(`/api/models/${modelId}/versions`, { token: aliceToken });
  assert.equal(versRes.status, 200);
  assert.ok(versRes.data.versions.length >= 1);
  const firstVersionId = versRes.data.versions[0].id as string;

  const actVerRes = await apiJson(`/api/models/${modelId}/versions/${firstVersionId}/activate`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(actVerRes.status, 200);

  const deactRes = await apiJson(`/api/models/${modelId}/deactivate`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(deactRes.status, 200);
  assert.equal(deactRes.data.model.status, 'ready');

  const actRes = await apiJson(`/api/models/${modelId}/activate`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(actRes.status, 200);
  assert.equal(actRes.data.model.status, 'serving');

  // Stop deployment
  const depStop = await apiJson(`/api/deployments/${depId}/stop`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(depStop.data.deployment.status, 'STOPPED');

  // Inference provider status check (no silent fallback)
  const provRes = await apiJson('/api/inference/providers', { token: aliceToken });
  assert.equal(provRes.status, 200);
  assert.equal(provRes.data.localLora.status, 'HEALTHY');

  // 7. Billing Dev Test Checkout + Refund + Stripe Webhook HMAC verification
  const devCheckout = await apiJson('/api/billing/dev-test-checkout', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ planType: 'standard', includeSupport: true, couponCode: 'SPARK2026' }),
  });
  assert.equal(devCheckout.status, 201);
  assert.equal(devCheckout.data.mode, 'DEV_TEST');
  const paymentId = devCheckout.data.paymentId as string;

  const refundRes = await apiJson(`/api/billing/payments/${paymentId}/refund`, {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(refundRes.status, 200);
  assert.equal(refundRes.data.status, 'refunded');

  // Stripe Webhook test with pending payment row
  const db = getDb();
  const stripePayId = 'pay-stripe-test-1';
  const stripeSessionId = 'cs_test_webhook_123';
  const aliceRow = db.prepare("SELECT id FROM users WHERE email = 'alice@tenant.test'").get() as { id: string };
  db.prepare(
    `INSERT INTO payments (id, user_id, stripe_session_id, mode, plan_type, include_support, amount_cents, currency, status, invoice_number, created_at, updated_at)
     VALUES (?, ?, ?, 'STRIPE_TEST', 'enterprise', 0, 62000, 'usd', 'pending', 'INV-STR-1', ?, ?)`
  ).run(stripePayId, aliceRow.id, stripeSessionId, new Date().toISOString(), new Date().toISOString());

  const webhookPayload = JSON.stringify({
    id: 'evt_test_001',
    type: 'checkout.session.completed',
    data: { object: { id: stripeSessionId } },
  });
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto
    .createHmac('sha256', process.env.STRIPE_WEBHOOK_SECRET!)
    .update(`${ts}.${webhookPayload}`)
    .digest('hex');

  const badWebhook = await fetch(`${baseUrl}/api/billing/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${ts},v1=${'a'.repeat(64)}` },
    body: webhookPayload,
  });
  assert.equal(badWebhook.status, 400);

  const okWebhook = await fetch(`${baseUrl}/api/billing/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': `t=${ts},v1=${sig}` },
    body: webhookPayload,
  });
  assert.equal(okWebhook.status, 200);
  const aliceAfterWebhook = await apiJson('/api/auth/me', { token: aliceToken });
  assert.equal(aliceAfterWebhook.data.user.licenseMode, 'STRIPE_VERIFIED');
  assert.equal(aliceAfterWebhook.data.user.plan, 'enterprise');

  // 8. Admin RBAC enforcement & SQLite VACUUM INTO Backup + Integrity Verification
  const nonAdminOverview = await apiJson('/api/admin/overview', { token: aliceToken });
  assert.equal(nonAdminOverview.status, 403);

  const adminOverview = await apiJson('/api/admin/overview', { token: adminToken });
  assert.equal(adminOverview.status, 200);
  assert.equal(adminOverview.data.health.database.healthy, true);

  const bkpRes = await apiJson('/api/admin/backups', { method: 'POST', token: adminToken });
  assert.equal(bkpRes.status, 201);
  const bkpVerify = await apiJson(`/api/admin/backups/${bkpRes.data.backup.id}/verify`, {
    method: 'POST',
    token: adminToken,
  });
  assert.equal(bkpVerify.status, 200);
  assert.equal(bkpVerify.data.valid, true);
  assert.equal(bkpVerify.data.sha256Matches, true);
  assert.equal(bkpVerify.data.sqliteIntegrityOk, true);

  // 9. Comprehensive 28-Check Diagnostics, 19-Node Architecture Topology & OpenAPI 3.0 Spec
  const diagAll = await apiJson('/api/system/tests/run-all', {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(diagAll.status, 200);
  assert.equal(diagAll.data.tests.length, 28);

  const singleSecTest = await apiJson('/api/system/tests/sec-webhook-hmac/run', {
    method: 'POST',
    token: aliceToken,
  });
  assert.equal(singleSecTest.status, 200);
  assert.equal(singleSecTest.data.test.status, 'PASS');

  const topoRes = await apiJson('/api/architecture/topology');
  assert.equal(topoRes.status, 200);
  assert.equal(topoRes.data.nodes.length, 19);

  const openapiRes = await apiJson('/api/openapi.json');
  assert.equal(openapiRes.status, 200);
  assert.equal(openapiRes.data.openapi, '3.0.3');

  // 10. Security Hardening Regression Suite
  // (a) Cookie-only mutation CSRF defenses
  const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'alice@tenant.test', password: 'AlicePassword123!' }),
  });
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get('set-cookie') || '';
  const cookiePair = setCookie.split(';')[0];
  assert.ok(cookiePair.startsWith('sparkai_session='));
  assert.ok(setCookie.toLowerCase().includes('httponly'));

  const csrfEvilOrigin = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookiePair,
      Origin: 'https://evil.example',
    },
    body: JSON.stringify({ name: 'Hijacked' }),
  });
  assert.equal(csrfEvilOrigin.status, 403);

  const csrfMissingOrigin = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookiePair,
    },
    body: JSON.stringify({ name: 'Hijacked' }),
  });
  assert.equal(csrfMissingOrigin.status, 403);

  const csrfValidOrigin = await fetch(`${baseUrl}/api/auth/profile`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookiePair,
      Origin: baseUrl,
    },
    body: JSON.stringify({ name: 'Alice ML Verified' }),
  });
  assert.equal(csrfValidOrigin.status, 200);

  // (b) Reset-password token must NOT be leaked in HTTP response
  const resetReq = await apiJson('/api/auth/request-reset', {
    method: 'POST',
    body: JSON.stringify({ email: 'alice@tenant.test' }),
  });
  assert.equal(resetReq.status, 200);
  assert.equal(resetReq.data.devResetToken, undefined);

  // (c) Last admin cannot be demoted or self-deleted while other users exist
  const adminMe = await apiJson('/api/auth/me', { token: adminToken });
  const adminId = adminMe.data.user.id as string;
  const demoteLastAdmin = await apiJson(`/api/admin/users/${adminId}/role`, {
    method: 'PATCH',
    token: adminToken,
    body: JSON.stringify({ role: 'user' }),
  });
  assert.equal(demoteLastAdmin.status, 409);

  const deleteLastAdmin = await apiJson('/api/auth/account', {
    method: 'DELETE',
    token: adminToken,
    body: JSON.stringify({ password: 'AdminPassword123!' }),
  });
  assert.equal(deleteLastAdmin.status, 409);

  // (d) Training job sanitizes malicious modelName so Content-Disposition header stays safe
  const injTrain = await apiJson('/api/training/jobs', {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({
      datasetId: dsId,
      modelName: 'evil";filename="x.exe',
      epochs: 1,
      batchSize: 4,
    }),
  });
  assert.equal(injTrain.status, 202);
  let injJob: any = null;
  for (let i = 0; i < 40; i++) {
    const poll = await apiJson(`/api/training/jobs/${injTrain.data.job_id}`, { token: aliceToken });
    if (poll.data.job.status === 'completed' || poll.data.job.status === 'failed') {
      injJob = poll.data.job;
      break;
    }
    await new Promise((r) => setTimeout(r, 60));
  }
  assert.equal(injJob?.status, 'completed');
  const dlResp = await fetch(`${baseUrl}/api/models/${injJob.modelId}/download`, {
    headers: { Authorization: `Bearer ${aliceToken}` },
  });
  assert.equal(dlResp.status, 200);
  const contentDisp = dlResp.headers.get('content-disposition') || '';
  assert.ok(!contentDisp.includes('x.exe"'));
  assert.match(contentDisp, /^attachment; filename="[a-zA-Z0-9._-]+_adapter_weights\.json"$/);

  // (e) Inference rejects invalid provider enum and overly long prompts
  const badProvider = await apiJson(`/api/models/${modelId}/predict`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ prompt: 'hello', provider: 'unknown-provider' }),
  });
  assert.equal(badProvider.status, 400);

  const oversizedPrompt = await apiJson(`/api/models/${modelId}/predict`, {
    method: 'POST',
    token: aliceToken,
    body: JSON.stringify({ prompt: 'x'.repeat(16005), provider: 'local-lora' }),
  });
  assert.equal(oversizedPrompt.status, 400);

  // (f) Security headers & strict X-Request-Id sanitization
  const hdrResp = await fetch(`${baseUrl}/api/health`, {
    headers: { 'X-Request-Id': 'bad<script>alert(1)</script>!' },
  });
  assert.equal(hdrResp.status, 200);
  assert.equal(hdrResp.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(hdrResp.headers.get('cache-control'), 'no-store');
  assert.equal(hdrResp.headers.get('x-powered-by'), null);
  const returnedReqId = hdrResp.headers.get('x-request-id') || '';
  assert.match(returnedReqId, /^[a-zA-Z0-9._-]{1,64}$/);
  assert.ok(!returnedReqId.includes('script'));
});
