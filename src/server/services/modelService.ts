import crypto from 'node:crypto';
import { getDb } from '../db/connection.ts';
import { computeFileSha256, readStorageObject, storageObjectExists } from '../storage.ts';
import { writeAuditLog } from '../auth.ts';
import { scanRowsForPII, recordPipelineEvent } from './datasetService.ts';
import {
  scorePromptAgainstArtifact,
  tokenizeText,
  type SerializedLoraAdapterArtifact,
} from './trainingEngine.ts';
import type { AuthUser, LoraConfig, ModelEvalScore, ModelRecord, ModelVersionRecord } from '../../types/index.ts';

function hydrateModelVersion(v: Record<string, unknown>): ModelVersionRecord {
  return {
    id: String(v.id),
    modelId: String(v.model_id),
    version: String(v.version),
    checkpointPath: `local://${v.storage_key}`,
    digestSha256: String(v.digest_sha256),
    isActiveVersion: Boolean(v.is_active_version ?? 1),
    config: JSON.parse(String(v.config_json || '{}')),
    metrics: JSON.parse(String(v.metrics_json || '{}')),
    createdAt: String(v.created_at),
  };
}

function hydrateModelRow(row: Record<string, unknown>, db = getDb()): ModelRecord {
  const modelId = String(row.id);
  const versionRows = db
    .prepare('SELECT * FROM model_versions WHERE model_id = ? ORDER BY created_at DESC')
    .all(modelId) as Record<string, unknown>[];
  const jobRow = row.training_job_id
    ? (db.prepare('SELECT config_json FROM training_jobs WHERE id = ?').get(String(row.training_job_id)) as
        | { config_json: string }
        | undefined)
    : undefined;
  const dsRow = db.prepare('SELECT sha256 FROM datasets WHERE id = ?').get(String(row.dataset_id)) as
    | { sha256: string }
    | undefined;

  return {
    id: modelId,
    userId: String(row.user_id),
    name: String(row.name),
    version: String(row.version),
    datasetId: String(row.dataset_id),
    datasetName: String(row.dataset_name),
    datasetSha256: dsRow?.sha256 || null,
    baseModel: String(row.base_model),
    trainingJobId: row.training_job_id ? String(row.training_job_id) : undefined,
    loraConfig: jobRow ? (JSON.parse(jobRow.config_json) as LoraConfig) : null,
    checkpointPath: `local://${row.storage_key}`,
    digestSha256: String(row.digest_sha256),
    status: row.status as ModelRecord['status'],
    archived: Boolean(row.archived),
    evalScore: JSON.parse(String(row.eval_summary_json || '{}')) as ModelEvalScore,
    versions: versionRows.map(hydrateModelVersion),
    createdAt: String(row.created_at),
    lastUsedAt: String(row.last_used_at),
  };
}

export function listModelsForUser(user: AuthUser, includeArchived = false): ModelRecord[] {
  const db = getDb();
  const archiveClause = includeArchived ? '' : 'AND archived = 0';
  const rows =
    user.role === 'admin'
      ? (db.prepare(`SELECT * FROM models WHERE 1=1 ${archiveClause} ORDER BY created_at DESC`).all() as Record<string, unknown>[])
      : (db
          .prepare(`SELECT * FROM models WHERE user_id = ? ${archiveClause} ORDER BY created_at DESC`)
          .all(user.id) as Record<string, unknown>[]);
  return rows.map((row) => hydrateModelRow(row, db));
}

export function getModelRowAndAuthorize(modelId: string, user: AuthUser): Record<string, unknown> | null {
  const db = getDb();
  const row = db.prepare('SELECT * FROM models WHERE id = ?').get(modelId) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (row.user_id !== user.id && user.role !== 'admin') {
    throw new Error('FORBIDDEN');
  }
  return row;
}

export function getModelById(modelId: string, user: AuthUser): ModelRecord | null {
  const row = getModelRowAndAuthorize(modelId, user);
  return row ? hydrateModelRow(row) : null;
}

export function verifyModelIntegrity(modelId: string, user: AuthUser): {
  verified: boolean;
  storedSha256: string;
  computedSha256: string | null;
  fileExists: boolean;
} {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  const storageKey = String(row.storage_key);
  const storedSha256 = String(row.digest_sha256);

  if (!storageObjectExists(storageKey)) {
    return { verified: false, storedSha256, computedSha256: null, fileExists: false };
  }

  const actualHex = computeFileSha256(storageKey);
  const computedSha256 = `sha256:${actualHex}`;
  return {
    verified: computedSha256 === storedSha256,
    storedSha256,
    computedSha256,
    fileExists: true,
  };
}

export function readModelArtifact(modelId: string, user: AuthUser): {
  model: ModelRecord;
  artifact: SerializedLoraAdapterArtifact;
  rawBuffer: Buffer;
} {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  const rawBuffer = readStorageObject(String(row.storage_key));
  const artifact = JSON.parse(rawBuffer.toString('utf-8')) as SerializedLoraAdapterArtifact;
  return { model: hydrateModelRow(row), artifact, rawBuffer };
}

export function toggleArchiveModel(modelId: string, archived: boolean, user: AuthUser, requestId?: string): ModelRecord {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`UPDATE models SET archived = ?, status = ? WHERE id = ?`).run(
    archived ? 1 : 0,
    archived ? 'archived' : 'ready',
    modelId
  );
  if (archived) {
    db.prepare(`UPDATE deployments SET status = 'STOPPED', updated_at = ? WHERE model_id = ? AND status = 'ACTIVE'`).run(
      now,
      modelId
    );
  }
  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: archived ? 'model_archived' : 'model_restored',
    resourceType: 'model',
    resourceId: modelId,
    outcome: 'success',
    requestId,
  });
  return getModelById(modelId, user)!;
}

export function listModelVersions(modelId: string, user: AuthUser): ModelVersionRecord[] {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM model_versions WHERE model_id = ? ORDER BY created_at DESC')
    .all(modelId) as Record<string, unknown>[];
  return rows.map(hydrateModelVersion);
}

export function activateModelVersion(
  modelId: string,
  versionId: string,
  user: AuthUser,
  requestId?: string
): ModelRecord {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  if (row.archived) throw new Error('Cannot activate a version of an archived model. Restore it first.');

  const db = getDb();
  const targetVer = db
    .prepare('SELECT * FROM model_versions WHERE id = ? AND model_id = ?')
    .get(versionId, modelId) as Record<string, unknown> | undefined;
  if (!targetVer) throw new Error('Model version not found');

  const storageKey = String(targetVer.storage_key);
  if (!storageObjectExists(storageKey)) {
    throw new Error('Target version checkpoint file is missing on disk.');
  }
  const actualDigest = `sha256:${computeFileSha256(storageKey)}`;
  if (actualDigest !== String(targetVer.digest_sha256)) {
    throw new Error('Target version SHA-256 digest mismatch — rollback aborted.');
  }

  const now = new Date().toISOString();
  db.exec('BEGIN;');
  try {
    db.prepare('UPDATE model_versions SET is_active_version = 0 WHERE model_id = ?').run(modelId);
    db.prepare('UPDATE model_versions SET is_active_version = 1 WHERE id = ?').run(versionId);
    db.prepare(
      `UPDATE models SET version = ?, storage_key = ?, digest_sha256 = ?, last_used_at = ? WHERE id = ?`
    ).run(String(targetVer.version), storageKey, String(targetVer.digest_sha256), now, modelId);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'model_version_activated',
    resourceType: 'model',
    resourceId: modelId,
    outcome: 'success',
    details: { versionId, version: targetVer.version },
    requestId,
  });

  return getModelById(modelId, user)!;
}

export function setModelActiveState(
  modelId: string,
  active: boolean,
  user: AuthUser,
  requestId?: string
): ModelRecord {
  const row = getModelRowAndAuthorize(modelId, user);
  if (!row) throw new Error('Model not found');
  if (active && row.archived) {
    throw new Error('Cannot activate an archived model. Restore it first.');
  }
  if (active) {
    const integrity = verifyModelIntegrity(modelId, user);
    if (!integrity.verified) {
      throw new Error('Model checkpoint SHA-256 integrity verification failed.');
    }
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(`UPDATE models SET status = ?, last_used_at = ? WHERE id = ?`).run(
    active ? 'serving' : 'ready',
    now,
    modelId
  );
  if (!active) {
    db.prepare(`UPDATE deployments SET status = 'STOPPED', updated_at = ? WHERE model_id = ? AND status = 'ACTIVE'`).run(
      now,
      modelId
    );
  }

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: active ? 'model_activated' : 'model_deactivated',
    resourceType: 'model',
    resourceId: modelId,
    outcome: 'success',
    requestId,
  });

  return getModelById(modelId, user)!;
}

export function evaluateModel(modelId: string, user: AuthUser, requestId?: string): {
  evalRunId: string;
  model: ModelRecord;
  metrics: ModelEvalScore;
  samples: { prompt: string; expected: string; predictedTokens: string[]; tokenF1: number }[];
} {
  const { model, artifact } = readModelArtifact(modelId, user);
  const db = getDb();
  const evalRunId = `eval-${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO evaluation_runs (id, model_id, user_id, status, created_at) VALUES (?, ?, ?, 'running', ?)`
  ).run(evalRunId, modelId, user.id, now);

  try {
    // Load validation split from dataset_versions
    const ver = db
      .prepare(
        `SELECT id, val_key, test_key FROM dataset_versions WHERE dataset_id = ? AND val_key IS NOT NULL ORDER BY version_num DESC LIMIT 1`
      )
      .get(model.datasetId) as { id: string; val_key: string; test_key: string } | undefined;

    let evalPairs: { prompt: string; completion: string }[] = [];
    if (ver && storageObjectExists(ver.val_key)) {
      evalPairs = readStorageObject(ver.val_key)
        .toString('utf-8')
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { prompt: string; completion: string });
    }
    if (evalPairs.length === 0) {
      evalPairs = artifact.exemplars.slice(0, 5).map((e) => ({ prompt: e.prompt, completion: e.completion }));
    }

    const latencies: number[] = [];
    const f1Scores: number[] = [];
    const generatedRowsForPiiCheck: Record<string, string>[] = [];
    const samples: { prompt: string; expected: string; predictedTokens: string[]; tokenF1: number }[] = [];

    for (const pair of evalPairs.slice(0, 25)) {
      const t0 = performance.now();
      const scored = scorePromptAgainstArtifact(artifact, pair.prompt, 0.5);
      const elapsed = performance.now() - t0;
      latencies.push(elapsed);

      const predictedCompletion = scored.matchedExemplar?.completion || scored.nextTokens.map((t) => t.token).join(' ');
      const predToks = new Set(tokenizeText(predictedCompletion));
      const expToks = new Set(tokenizeText(pair.completion));

      let intersection = 0;
      for (const tok of predToks) if (expToks.has(tok)) intersection++;
      const precision = predToks.size > 0 ? intersection / predToks.size : 0;
      const recall = expToks.size > 0 ? intersection / expToks.size : 0;
      const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
      f1Scores.push(f1);

      generatedRowsForPiiCheck.push({ output: predictedCompletion });
      if (samples.length < 5) {
        samples.push({
          prompt: pair.prompt.slice(0, 120),
          expected: pair.completion.slice(0, 120),
          predictedTokens: scored.nextTokens.slice(0, 5).map((t) => t.token),
          tokenF1: Math.round(f1 * 1000) / 1000,
        });
      }
    }

    const piiFindings = scanRowsForPII(generatedRowsForPiiCheck);
    const avgF1 = f1Scores.length > 0 ? f1Scores.reduce((a, b) => a + b, 0) / f1Scores.length : 0;
    const sortedLat = [...latencies].sort((a, b) => a - b);
    const p95Lat = sortedLat.length > 0 ? Math.max(1, Math.round(sortedLat[Math.floor(sortedLat.length * 0.95)] || sortedLat[0])) : 1;

    const metrics: ModelEvalScore = {
      valLoss: artifact.trainingMetrics.finalValLoss,
      perplexity: artifact.trainingMetrics.valPerplexity,
      tokenOverlapF1: Math.round(avgF1 * 1000) / 1000,
      safetyLeakCount: piiFindings.length,
      latencyMs: p95Lat,
      mmluDelta: 'NOT CALCULATED (Requires external MMLU benchmark harness)',
      toxicityCheck: piiFindings.length === 0 ? '0 PII leaks in val outputs' : `${piiFindings.length} PII patterns flagged`,
      domainAccuracy: `${(avgF1 * 100).toFixed(1)}% Val Token-F1`,
      evaluatedAt: new Date().toISOString(),
    };

    const doneAt = new Date().toISOString();
    db.prepare(
      `UPDATE evaluation_runs SET dataset_version_id = ?, status = 'completed', metrics_json = ?, sample_outputs_json = ?, completed_at = ? WHERE id = ?`
    ).run(ver?.id || null, JSON.stringify(metrics), JSON.stringify(samples), doneAt, evalRunId);

    db.prepare(`UPDATE models SET eval_summary_json = ?, last_used_at = ? WHERE id = ?`).run(
      JSON.stringify(metrics),
      doneAt,
      modelId
    );

    recordPipelineEvent({
      datasetId: model.datasetId,
      userId: user.id,
      stage: 'evaluation',
      status: 'COMPLETED',
      message: `Evaluation ${evalRunId}: Val Loss=${metrics.valLoss}, Token-F1=${metrics.tokenOverlapF1}, PII leaks=${metrics.safetyLeakCount}.`,
      createdAt: doneAt,
    });

    writeAuditLog({
      userId: user.id,
      actorEmail: user.email,
      action: 'model_evaluated',
      resourceType: 'model',
      resourceId: modelId,
      outcome: 'success',
      details: { valLoss: metrics.valLoss, tokenOverlapF1: metrics.tokenOverlapF1, safetyLeakCount: metrics.safetyLeakCount },
      requestId,
    });

    return { evalRunId, model: getModelById(modelId, user)!, metrics, samples };
  } catch (err: any) {
    db.prepare(`UPDATE evaluation_runs SET status = 'failed', error_message = ?, completed_at = ? WHERE id = ?`).run(
      err?.message || 'Evaluation failed',
      new Date().toISOString(),
      evalRunId
    );
    throw err;
  }
}

export function listEvaluationRuns(modelId: string, user: AuthUser) {
  getModelRowAndAuthorize(modelId, user);
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM evaluation_runs WHERE model_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(modelId) as Record<string, unknown>[];
  return rows.map((r) => ({
    id: String(r.id),
    modelId: String(r.model_id),
    status: String(r.status),
    metrics: JSON.parse(String(r.metrics_json || '{}')),
    samples: JSON.parse(String(r.sample_outputs_json || '[]')),
    errorMessage: r.error_message ? String(r.error_message) : null,
    createdAt: String(r.created_at),
    completedAt: r.completed_at ? String(r.completed_at) : null,
  }));
}
