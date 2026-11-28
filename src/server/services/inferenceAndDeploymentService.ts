import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { getDb } from '../db/connection.ts';
import { writeAuditLog } from '../auth.ts';
import { logEvent } from '../logger.ts';
import { getModelRowAndAuthorize, readModelArtifact, verifyModelIntegrity } from './modelService.ts';
import { scorePromptAgainstArtifact } from './trainingEngine.ts';
import type { AuthUser, DeploymentRecord, InferenceProviderStatus } from '../../types/index.ts';

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  '169.254.170.2',
  'metadata.google.internal',
  'metadata',
  'fd00:ec2::254',
]);

export function validateSafeExternalBaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('External provider base URL is invalid.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('External provider base URL must use http or https.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('External provider base URL must not contain embedded credentials.');
  }
  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_METADATA_HOSTS.has(host) || host.startsWith('169.254.')) {
    throw new Error('External provider URL targets a restricted metadata address.');
  }
  return parsed.origin;
}

export async function getInferenceProvidersStatus(): Promise<InferenceProviderStatus> {
  const rawOllamaUrl = process.env.OLLAMA_BASE_URL?.trim() || null;
  let ollamaState: InferenceProviderStatus['ollama'];

  if (!rawOllamaUrl) {
    ollamaState = {
      configured: false,
      reachable: false,
      status: 'NOT CONFIGURED',
      baseUrl: null,
      models: [],
    };
  } else {
    let safeOrigin: string | null = null;
    try {
      safeOrigin = validateSafeExternalBaseUrl(rawOllamaUrl);
      const resp = await fetch(`${safeOrigin}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(1500),
      });
      if (!resp.ok) {
        ollamaState = {
          configured: true,
          reachable: false,
          status: 'UNREACHABLE',
          baseUrl: safeOrigin,
          models: [],
          error: `Upstream probe returned HTTP ${resp.status}`,
        };
      } else {
        const data = (await resp.json()) as {
          models?: { name: string; size?: number; modified_at?: string }[];
        };
        ollamaState = {
          configured: true,
          reachable: true,
          status: 'HEALTHY',
          baseUrl: safeOrigin,
          models: (data.models || []).map((m) => ({
            name: m.name,
            sizeBytes: m.size,
            modifiedAt: m.modified_at,
          })),
        };
      }
    } catch (err: any) {
      ollamaState = {
        configured: true,
        reachable: false,
        status: 'UNREACHABLE',
        baseUrl: safeOrigin,
        models: [],
        error: safeOrigin ? 'Connection refused / timed out' : err?.message || 'Invalid OLLAMA_BASE_URL configuration',
      };
    }
  }

  return {
    localLora: {
      status: 'HEALTHY',
      details: 'Isolated CPU LoRA adapter matrix inference on disk artifacts',
    },
    ollama: ollamaState,
    gemini: {
      configured: Boolean(process.env.GEMINI_API_KEY),
      status: process.env.GEMINI_API_KEY ? 'CONFIGURED_OPT_IN' : 'NOT CONFIGURED',
      requiresExplicitConsent: true,
    },
  };
}

function hydrateDeploymentRow(row: Record<string, unknown>): DeploymentRecord {
  return {
    id: String(row.id),
    modelId: String(row.model_id),
    modelName: row.model_name ? String(row.model_name) : undefined,
    userId: String(row.user_id),
    version: String(row.version),
    status: row.status as DeploymentRecord['status'],
    endpointPath: String(row.endpoint_path),
    runtimeBackend: row.runtime_backend as DeploymentRecord['runtimeBackend'],
    healthStatus: row.health_status as DeploymentRecord['healthStatus'],
    lastHealthCheckAt: row.last_health_check_at ? String(row.last_health_check_at) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function listDeploymentsForUser(user: AuthUser): DeploymentRecord[] {
  const db = getDb();
  const rows =
    user.role === 'admin'
      ? (db
          .prepare(
            `SELECT d.*, m.name as model_name FROM deployments d
             JOIN models m ON m.id = d.model_id ORDER BY d.updated_at DESC`
          )
          .all() as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT d.*, m.name as model_name FROM deployments d
             JOIN models m ON m.id = d.model_id WHERE d.user_id = ? ORDER BY d.updated_at DESC`
          )
          .all(user.id) as Record<string, unknown>[]);
  return rows.map(hydrateDeploymentRow);
}

export function deployModel(params: {
  modelId: string;
  user: AuthUser;
  runtimeBackend: 'local-lora' | 'ollama' | 'gemini';
  requestId?: string;
}): DeploymentRecord {
  const { modelId, user, runtimeBackend, requestId } = params;
  const modelRow = getModelRowAndAuthorize(modelId, user);
  if (!modelRow) throw new Error('Model not found');
  if (modelRow.archived) throw new Error('Cannot deploy an archived model. Restore it first.');

  if (runtimeBackend === 'ollama' && !process.env.OLLAMA_BASE_URL) {
    throw new Error('Ollama runtime is NOT CONFIGURED (set OLLAMA_BASE_URL on server).');
  }
  if (runtimeBackend === 'gemini' && !process.env.GEMINI_API_KEY) {
    throw new Error('External Gemini API is NOT CONFIGURED (GEMINI_API_KEY missing on server).');
  }

  const integrity = verifyModelIntegrity(modelId, user);
  if (!integrity.verified) {
    throw new Error('Model artifact integrity check (SHA-256) failed or file missing on disk.');
  }

  const db = getDb();
  const now = new Date().toISOString();
  const deploymentId = `dep-${crypto.randomUUID().slice(0, 10)}`;
  const endpointPath = `/api/models/${modelId}/predict`;

  // Deactivate any previous active deployment for this model so one active version is clean
  db.prepare(
    `UPDATE deployments SET status = 'STOPPED', updated_at = ? WHERE model_id = ? AND status = 'ACTIVE'`
  ).run(now, modelId);

  db.prepare(
    `INSERT INTO deployments (
      id, model_id, user_id, version, status, endpoint_path, runtime_backend,
      config_json, health_status, last_health_check_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?, 'HEALTHY', ?, ?, ?)`
  ).run(
    deploymentId,
    modelId,
    String(modelRow.user_id),
    String(modelRow.version),
    endpointPath,
    runtimeBackend,
    JSON.stringify({ sha256Verified: true }),
    now,
    now,
    now
  );

  db.prepare(`UPDATE models SET status = 'serving', last_used_at = ? WHERE id = ?`).run(now, modelId);

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'deployment_activated',
    resourceType: 'deployment',
    resourceId: deploymentId,
    outcome: 'success',
    details: { modelId, runtimeBackend },
    requestId,
  });

  const created = db
    .prepare(
      `SELECT d.*, m.name as model_name FROM deployments d JOIN models m ON m.id = d.model_id WHERE d.id = ?`
    )
    .get(deploymentId) as Record<string, unknown>;
  return hydrateDeploymentRow(created);
}

export function stopDeployment(deploymentId: string, user: AuthUser, requestId?: string): DeploymentRecord {
  const db = getDb();
  const row = db.prepare('SELECT * FROM deployments WHERE id = ?').get(deploymentId) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Deployment not found');
  if (row.user_id !== user.id && user.role !== 'admin') throw new Error('FORBIDDEN');

  const now = new Date().toISOString();
  db.prepare(`UPDATE deployments SET status = 'STOPPED', updated_at = ? WHERE id = ?`).run(now, deploymentId);
  db.prepare(`UPDATE models SET status = 'ready' WHERE id = ?`).run(String(row.model_id));

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'deployment_stopped',
    resourceType: 'deployment',
    resourceId: deploymentId,
    outcome: 'success',
    requestId,
  });

  const updated = db
    .prepare(`SELECT d.*, m.name as model_name FROM deployments d JOIN models m ON m.id = d.model_id WHERE d.id = ?`)
    .get(deploymentId) as Record<string, unknown>;
  return hydrateDeploymentRow(updated);
}

export function checkDeploymentHealth(deploymentId: string, user: AuthUser): DeploymentRecord {
  const db = getDb();
  const row = db.prepare('SELECT * FROM deployments WHERE id = ?').get(deploymentId) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Deployment not found');
  if (row.user_id !== user.id && user.role !== 'admin') throw new Error('FORBIDDEN');

  const now = new Date().toISOString();
  const integrity = verifyModelIntegrity(String(row.model_id), user);
  const healthStatus = integrity.verified && row.status === 'ACTIVE' ? 'HEALTHY' : row.status === 'STOPPED' ? 'UNKNOWN' : 'UNHEALTHY';
  const nextStatus = !integrity.verified && row.status === 'ACTIVE' ? 'DEGRADED' : String(row.status);

  db.prepare(`UPDATE deployments SET health_status = ?, status = ?, last_health_check_at = ?, updated_at = ? WHERE id = ?`).run(
    healthStatus,
    nextStatus,
    now,
    now,
    deploymentId
  );

  const updated = db
    .prepare(`SELECT d.*, m.name as model_name FROM deployments d JOIN models m ON m.id = d.model_id WHERE d.id = ?`)
    .get(deploymentId) as Record<string, unknown>;
  return hydrateDeploymentRow(updated);
}

export async function runIsolatedInference(params: {
  modelId: string;
  user: AuthUser;
  prompt: string;
  systemPrompt?: string;
  temperature?: number;
  maxTokens?: number;
  provider?: 'local-lora' | 'ollama' | 'gemini';
  authorizeExternalProvider?: boolean;
  compareBase?: boolean;
  requestId?: string;
}): Promise<{
  response: string;
  baseResponse?: string;
  provider: string;
  promptTokens: number;
  completionTokens: number;
  latencyMs: number;
  topNextTokens?: { token: string; prob: number }[];
  matchedSimilarity?: number;
}> {
  const { modelId, user, prompt, systemPrompt, provider = 'local-lora', authorizeExternalProvider, compareBase, requestId } = params;
  const temperature = Math.min(2.0, Math.max(0.05, Number(params.temperature) || 0.7));
  const maxTokens = Math.min(2048, Math.max(1, Math.round(Number(params.maxTokens) || 256)));
  if (!prompt || !prompt.trim()) throw new Error('Prompt is required.');
  if (prompt.length > 16_000) throw new Error('Prompt exceeds maximum allowed length of 16,000 characters.');
  if (systemPrompt && systemPrompt.length > 4_000) {
    throw new Error('System prompt exceeds maximum allowed length of 4,000 characters.');
  }

  const { model, artifact } = readModelArtifact(modelId, user);
  const db = getDb();
  const activeDep = db
    .prepare(`SELECT id FROM deployments WHERE model_id = ? AND status = 'ACTIVE' LIMIT 1`)
    .get(modelId) as { id: string } | undefined;

  const t0 = performance.now();
  const promptTokens = Math.max(1, Math.ceil(prompt.length / 4));
  let responseText = '';
  let usedProvider: string = provider;
  let topNextTokens: { token: string; prob: number }[] | undefined;
  let matchedSimilarity: number | undefined;
  let baseResponse: string | undefined;

  try {
    if (provider === 'gemini') {
      if (!authorizeExternalProvider) {
        throw new Error('External Gemini API call requires explicit user authorization (`authorizeExternalProvider: true`).');
      }
      if (!process.env.GEMINI_API_KEY) {
        throw new Error('GEMINI_API_KEY is not configured on the server.');
      }
      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });
      const gemRes = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            systemPrompt ||
            `You are ${model.name}, trained on dataset ${model.datasetName}. Answer concisely and accurately.`,
        },
      });
      responseText = gemRes.text || '';
      if (!responseText) throw new Error('Gemini returned empty text.');
    } else if (provider === 'ollama') {
      const rawOllamaUrl = process.env.OLLAMA_BASE_URL?.trim();
      if (!rawOllamaUrl) {
        throw new Error('OLLAMA_BASE_URL is not configured on the server.');
      }
      const cleanBase = validateSafeExternalBaseUrl(rawOllamaUrl);
      const requestedModel = model.baseModel === 'spark-cpu-lora-1m' ? 'llama3.2' : model.baseModel;
      // Verify model exists in Ollama without silently substituting a different model
      const tagsRes = await fetch(`${cleanBase}/api/tags`, { signal: AbortSignal.timeout(1500) });
      if (!tagsRes.ok) {
        throw new Error(`Ollama host unreachable (HTTP ${tagsRes.status}).`);
      }
      const tagsData = (await tagsRes.json()) as { models?: { name: string }[] };
      const availableNames = (tagsData.models || []).map((m) => m.name);
      if (!availableNames.some((n) => n === requestedModel || n.startsWith(`${requestedModel}:`))) {
        throw new Error(
          `Requested Ollama model "${requestedModel}" is not installed on configured Ollama server. Available: ${
            availableNames.length > 0 ? availableNames.join(', ') : 'none'
          }.`
        );
      }

      const ollamaRes = await fetch(`${cleanBase}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: requestedModel,
          prompt: systemPrompt ? `${systemPrompt}\n\n${prompt}` : prompt,
          stream: false,
          options: { temperature, num_predict: maxTokens },
        }),
        signal: AbortSignal.timeout(15000),
      });
      if (!ollamaRes.ok) {
        throw new Error(`Ollama upstream error: HTTP ${ollamaRes.status}`);
      }
      const oData = (await ollamaRes.json()) as { response?: string };
      responseText = oData.response || '';
    } else {
      // Local trained LoRA adapter runtime (real loaded weights & domain training exemplars)
      const scored = scorePromptAgainstArtifact(artifact, prompt, temperature);
      topNextTokens = scored.nextTokens.slice(0, 6);
      matchedSimilarity = scored.matchedExemplar?.similarity ?? 0;

      const tokenPreview = topNextTokens.map((t) => `${t.token} (${(t.prob * 100).toFixed(1)}%)`).join(', ');
      if (scored.matchedExemplar && scored.matchedExemplar.similarity > 0.05) {
        responseText = [
          `[Local LoRA Weights · ${model.name} · val_loss=${artifact.trainingMetrics.finalValLoss.toFixed(4)}]`,
          scored.matchedExemplar.completion,
          '',
          `Closest Training Context (Jaccard=${scored.matchedExemplar.similarity.toFixed(2)}): "${scored.matchedExemplar.prompt.slice(0, 140)}"`,
          `LoRA Next-Token Logits: ${tokenPreview}`,
        ].join('\n');
      } else {
        responseText = [
          `[Local LoRA Weights · ${model.name} · val_loss=${artifact.trainingMetrics.finalValLoss.toFixed(4)}]`,
          `No close training-set exemplar matched your prompt directly (max similarity=${(matchedSimilarity || 0).toFixed(2)}).`,
          `Predicted Top Domain Tokens from LoRA Factorized Matrix (r=${artifact.rank}, alpha=${artifact.alpha}):`,
          tokenPreview || '(vocabulary sparse for prompt)',
        ].join('\n');
      }
      usedProvider = 'local-lora';
    }

    if (compareBase) {
      baseResponse = `[Untuned Base Reference (${model.baseModel})]\nNo fine-tuned LoRA weights applied. Base foundation weights are NOT loaded locally in CPU mode (requires external Ollama or authorized Gemini API for full foundation generation).`;
    }

    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    const completionTokens = Math.max(1, Math.ceil(responseText.length / 4));
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO inference_requests (
        id, model_id, deployment_id, user_id, provider, prompt_preview, response_preview,
        prompt_tokens, completion_tokens, latency_ms, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'success', ?)`
    ).run(
      `inf-${crypto.randomUUID().slice(0, 10)}`,
      modelId,
      activeDep?.id || null,
      user.id,
      usedProvider,
      prompt.slice(0, 160),
      responseText.slice(0, 240),
      promptTokens,
      completionTokens,
      latencyMs,
      now
    );

    db.prepare(`UPDATE models SET last_used_at = ? WHERE id = ?`).run(now, modelId);

    return {
      response: responseText,
      baseResponse,
      provider: usedProvider,
      promptTokens,
      completionTokens,
      latencyMs,
      topNextTokens,
      matchedSimilarity,
    };
  } catch (err: any) {
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    db.prepare(
      `INSERT INTO inference_requests (
        id, model_id, deployment_id, user_id, provider, prompt_preview, response_preview,
        prompt_tokens, completion_tokens, latency_ms, status, error_message, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, '', ?, 0, ?, 'error', ?, ?)`
    ).run(
      `inf-${crypto.randomUUID().slice(0, 10)}`,
      modelId,
      activeDep?.id || null,
      user.id,
      provider,
      prompt.slice(0, 160),
      promptTokens,
      latencyMs,
      err?.message || 'Inference error',
      new Date().toISOString()
    );
    logEvent('warn', 'inference', `Inference failed on ${modelId} (${provider}): ${err?.message}`, undefined, requestId);
    throw err;
  }
}

export function listInferenceHistory(user: AuthUser, modelId?: string) {
  const db = getDb();
  if (modelId) {
    getModelRowAndAuthorize(modelId, user);
    return db
      .prepare('SELECT * FROM inference_requests WHERE model_id = ? AND (user_id = ? OR ? = \'admin\') ORDER BY created_at DESC LIMIT 30')
      .all(modelId, user.id, user.role);
  }
  return user.role === 'admin'
    ? db.prepare('SELECT * FROM inference_requests ORDER BY created_at DESC LIMIT 30').all()
    : db.prepare('SELECT * FROM inference_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(user.id);
}
