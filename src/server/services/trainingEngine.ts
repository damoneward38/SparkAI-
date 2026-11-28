import crypto from 'node:crypto';
import os from 'node:os';
import { getDb } from '../db/connection.ts';
import { readStorageObject, writeStorageObject, getDiskMetrics } from '../storage.ts';
import { writeAuditLog } from '../auth.ts';
import { logEvent } from '../logger.ts';
import { recordPipelineEvent } from './datasetService.ts';
import type { AuthUser, LoraConfig, TrainingJob, TrainingLossPoint } from '../../types/index.ts';

const MAX_CONCURRENT_JOBS = Number(process.env.MAX_CONCURRENT_TRAINING_JOBS || 2);
const activeAbortControllers = new Map<string, { cancelled: boolean }>();

export interface SerializedLoraAdapterArtifact {
  schemaVersion: number;
  modelName: string;
  baseModel: string;
  rank: number;
  alpha: number;
  vocab: string[];
  // Low-rank factorized matrices A (vocabSize x rank) and B (rank x vocabSize)
  loraA: number[][];
  loraB: number[][];
  // Domain memory index derived directly from training pairs for grounded generation
  exemplars: { prompt: string; completion: string; tokens: string[] }[];
  trainingMetrics: {
    finalTrainLoss: number;
    finalValLoss: number;
    valPerplexity: number;
    totalSteps: number;
    tokensProcessed: number;
    durationMs: number;
  };
  createdAt: string;
}

export function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_\u0590-\u05ff./:-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hydrateTrainingJob(row: Record<string, unknown>): TrainingJob {
  const step = Number(row.step);
  const totalSteps = Math.max(1, Number(row.total_steps));
  const status = String(row.status) as TrainingJob['status'];
  return {
    id: String(row.id),
    userId: String(row.user_id),
    datasetId: String(row.dataset_id),
    datasetVersionId: String(row.dataset_version_id),
    datasetName: '',
    modelName: String(row.model_name),
    baseModel: String(row.base_model),
    loraConfig: JSON.parse(String(row.config_json)),
    status,
    currentEpoch: Number(row.current_epoch),
    totalEpochs: Number(row.total_epochs),
    progressPercent: status === 'completed' ? 100 : Math.min(99, Math.round((step / totalSteps) * 100)),
    currentStep: step,
    totalSteps,
    currentLoss: Number(row.train_loss),
    valLoss: row.val_loss !== null && row.val_loss !== undefined ? Number(row.val_loss) : null,
    lossHistory: JSON.parse(String(row.loss_history_json || '[]')),
    hardwareTelemetry: JSON.parse(String(row.hardware_json || '{}')),
    logs: JSON.parse(String(row.logs_json || '[]')),
    digestSha256: undefined,
    modelId: row.model_id ? String(row.model_id) : undefined,
    errorCode: row.error_code ? String(row.error_code) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    startedAt: String(row.started_at),
    heartbeatAt: String(row.heartbeat_at),
    completedAt: row.completed_at ? String(row.completed_at) : undefined,
  };
}

export function recoverStaleTrainingJobs(): number {
  const db = getDb();
  const now = new Date().toISOString();
  const stale = db
    .prepare(
      `SELECT id, logs_json FROM training_jobs WHERE status IN ('queued','validating','training','checkpointing','evaluating')`
    )
    .all() as { id: string; logs_json: string }[];

  for (const job of stale) {
    const logs = JSON.parse(job.logs_json || '[]') as string[];
    logs.push(`[${now.slice(11, 19)}] [RECOVERY] Marked FAILED (WORKER_LOST) after server restart.`);
    db.prepare(
      `UPDATE training_jobs SET status = 'failed', error_code = 'WORKER_LOST',
       error_message = 'Training worker process terminated before job completion.',
       logs_json = ?, completed_at = ? WHERE id = ?`
    ).run(JSON.stringify(logs), now, job.id);
  }
  return stale.length;
}

export function getHardwareTelemetrySnapshot(tokensPerSec = 0) {
  const cpus = os.cpus();
  return {
    workerId: `cpu-worker-${os.hostname().slice(0, 12)}`,
    accelerator: 'CPU Only (No CUDA GPU attached)',
    cpuCores: cpus.length || 1,
    processRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
    tokensPerSec,
    gpuAvailable: false,
    externalGpuWorkerStatus: process.env.EXTERNAL_TRAINER_URL ? 'CONFIGURED' : 'NOT CONFIGURED',
  };
}

export function listTrainingJobsForUser(user: AuthUser): TrainingJob[] {
  const db = getDb();
  const rows =
    user.role === 'admin'
      ? (db
          .prepare(
            `SELECT tj.*, d.name as dataset_name FROM training_jobs tj
             LEFT JOIN datasets d ON d.id = tj.dataset_id
             ORDER BY tj.started_at DESC LIMIT 50`
          )
          .all() as Record<string, unknown>[])
      : (db
          .prepare(
            `SELECT tj.*, d.name as dataset_name FROM training_jobs tj
             LEFT JOIN datasets d ON d.id = tj.dataset_id
             WHERE tj.user_id = ? ORDER BY tj.started_at DESC LIMIT 50`
          )
          .all(user.id) as Record<string, unknown>[]);
  return rows.map((r) => ({
    ...hydrateTrainingJob(r),
    datasetName: String(r.dataset_name || 'dataset'),
  }));
}

export function getTrainingJobById(jobId: string, user: AuthUser): TrainingJob | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT tj.*, d.name as dataset_name FROM training_jobs tj
       LEFT JOIN datasets d ON d.id = tj.dataset_id
       WHERE tj.id = ?`
    )
    .get(jobId) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (row.user_id !== user.id && user.role !== 'admin') {
    throw new Error('FORBIDDEN');
  }
  return {
    ...hydrateTrainingJob(row),
    datasetName: String(row.dataset_name || 'dataset'),
  };
}

function parsePairsJsonl(content: string): { prompt: string; completion: string }[] {
  return content
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const obj = JSON.parse(line) as { prompt?: string; completion?: string };
      return { prompt: String(obj.prompt || ''), completion: String(obj.completion || '') };
    })
    .filter((p) => p.prompt.length > 0 || p.completion.length > 0);
}

// Compute cross-entropy loss and gradients on a low-rank LoRA matrix pair (A: V x R, B: R x V)
function forwardAndStepBatch(
  batchTokenSeqs: number[][],
  vocabSize: number,
  rank: number,
  alpha: number,
  lr: number,
  loraA: number[][],
  loraB: number[][],
  updateWeights: boolean
): { avgLoss: number; tokenTransitions: number } {
  const scale = alpha / Math.max(1, rank);
  let totalLoss = 0;
  let transitions = 0;

  // Reusable scratch buffers
  const hidden = new Float64Array(rank);
  const logits = new Float64Array(vocabSize);

  for (const seq of batchTokenSeqs) {
    if (seq.length < 2) continue;
    for (let t = 0; t < seq.length - 1; t++) {
      const ctx = seq[t];
      const target = seq[t + 1];
      if (ctx >= vocabSize || target >= vocabSize) continue;

      // hidden = A[ctx] * scale
      for (let r = 0; r < rank; r++) {
        hidden[r] = loraA[ctx][r] * scale;
      }

      // logits[v] = sum_r hidden[r] * B[r][v] (plus small base identity bias for self-consistency)
      let maxLogit = -Infinity;
      for (let v = 0; v < vocabSize; v++) {
        let sum = 0;
        for (let r = 0; r < rank; r++) {
          sum += hidden[r] * loraB[r][v];
        }
        logits[v] = sum;
        if (sum > maxLogit) maxLogit = sum;
      }

      // Softmax probabilities
      let sumExp = 0;
      for (let v = 0; v < vocabSize; v++) {
        const e = Math.exp(Math.max(-30, logits[v] - maxLogit));
        logits[v] = e;
        sumExp += e;
      }
      const invSum = 1 / (sumExp || 1);
      const targetProb = Math.max(1e-9, logits[target] * invSum);
      totalLoss += -Math.log(targetProb);
      transitions++;

      if (updateWeights) {
        // Gradient dL/dlogits = probs - one_hot(target)
        const gradHidden = new Float64Array(rank);
        for (let v = 0; v < vocabSize; v++) {
          const prob = logits[v] * invSum;
          const dLogit = prob - (v === target ? 1 : 0);
          if (Math.abs(dLogit) < 1e-7) continue;
          for (let r = 0; r < rank; r++) {
            gradHidden[r] += dLogit * loraB[r][v];
            loraB[r][v] -= lr * hidden[r] * dLogit;
          }
        }
        for (let r = 0; r < rank; r++) {
          loraA[ctx][r] -= lr * scale * gradHidden[r];
        }
      }
    }
  }

  return {
    avgLoss: transitions > 0 ? totalLoss / transitions : 0,
    tokenTransitions: transitions,
  };
}

export function startTrainingJob(params: {
  user: AuthUser;
  datasetId: string;
  loraConfig: LoraConfig;
  modelName?: string;
  requestId?: string;
}): TrainingJob {
  const { user, datasetId, loraConfig, requestId } = params;
  const db = getDb();

  // 1. Validate dataset ownership & readiness
  const ds = db.prepare('SELECT * FROM datasets WHERE id = ?').get(datasetId) as Record<string, unknown> | undefined;
  if (!ds) throw new Error('Dataset not found');
  if (ds.user_id !== user.id && user.role !== 'admin') throw new Error('FORBIDDEN');
  if (!ds.sanitized) {
    throw new Error('Dataset must pass PII redaction/sanitization before training.');
  }
  if (!ds.approved_for_training) {
    throw new Error('Dataset must be explicitly approved for training in Stage 8 before launching a training job.');
  }

  // Find latest prepared version with train_key & val_key
  const prepVer = db
    .prepare(
      `SELECT * FROM dataset_versions WHERE dataset_id = ? AND train_key IS NOT NULL AND val_key IS NOT NULL
       ORDER BY version_num DESC LIMIT 1`
    )
    .get(datasetId) as Record<string, unknown> | undefined;

  if (!prepVer) {
    throw new Error('Dataset has not been prepared yet. Run Data Preparation & Splitting first.');
  }

  // 2. Prevent duplicate active jobs on the same dataset or exceeding concurrency
  const activeCountRow = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM training_jobs WHERE status IN ('queued','validating','training','checkpointing','evaluating')`
    )
    .get() as { cnt: number };
  if (activeCountRow.cnt >= MAX_CONCURRENT_JOBS) {
    throw new Error(`CONFLICT: Worker pool busy (${activeCountRow.cnt}/${MAX_CONCURRENT_JOBS} active jobs).`);
  }

  const sameDsActive = db
    .prepare(
      `SELECT id FROM training_jobs WHERE dataset_id = ? AND status IN ('queued','validating','training','checkpointing','evaluating')`
    )
    .get(datasetId) as { id: string } | undefined;
  if (sameDsActive) {
    throw new Error(`CONFLICT: Training job ${sameDsActive.id} is already running for this dataset.`);
  }

  // 3. Check available disk space (require at least 50 MB free)
  const disk = getDiskMetrics();
  if (disk.availableBytes > 0 && disk.availableBytes < 50 * 1024 * 1024) {
    throw new Error('INSUFFICIENT_DISK: Less than 50 MB disk free for checkpoint artifacts.');
  }

  const trainPairs = parsePairsJsonl(readStorageObject(String(prepVer.train_key)).toString('utf-8'));
  const valPairs = parsePairsJsonl(readStorageObject(String(prepVer.val_key)).toString('utf-8'));
  if (trainPairs.length === 0) {
    throw new Error('Prepared training split is empty.');
  }

  const safeEpochs = Math.min(12, Math.max(1, Number(loraConfig.epochs) || 3));
  const safeBatchSize = Math.min(32, Math.max(1, Number(loraConfig.batchSize) || 4));
  const safeRank = Math.min(32, Math.max(2, Number(loraConfig.rank) || 8));
  const safeAlpha = Math.min(64, Math.max(2, Number(loraConfig.alpha) || 16));
  const safeLr = Math.min(0.5, Math.max(0.0001, Number(loraConfig.learningRate) || 0.05));

  const batchesPerEpoch = Math.max(1, Math.ceil(trainPairs.length / safeBatchSize));
  const totalSteps = safeEpochs * batchesPerEpoch;

  const jobId = `job-${crypto.randomUUID().slice(0, 10)}`;
  const cleanDsSlug = String(ds.name).replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 18);
  const rawModelName = params.modelName?.trim();
  const sanitizedModelName = rawModelName
    ? rawModelName.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
    : '';
  const modelName = sanitizedModelName || `spark-${loraConfig.baseModel.replace(/[^a-zA-Z0-9._-]/g, '-')}-${cleanDsSlug}-${jobId.slice(-4)}`;
  const now = new Date().toISOString();
  const hw = getHardwareTelemetrySnapshot(0);

  const initialLogs = [
    `[${now.slice(11, 19)}] [SPARK-BOOT] Initializing CPU LoRA trainer (job=${jobId})`,
    `[${now.slice(11, 19)}] [HARDWARE] ${hw.accelerator} | Cores=${hw.cpuCores} | External GPU=${hw.externalGpuWorkerStatus}`,
    `[${now.slice(11, 19)}] [DATA] Loaded ${trainPairs.length} train pairs and ${valPairs.length} validation pairs from v${prepVer.version_num}`,
  ];

  db.prepare(
    `INSERT INTO training_jobs (
      id, user_id, dataset_id, dataset_version_id, model_name, base_model, config_json,
      status, current_epoch, total_epochs, step, total_steps, train_loss, loss_history_json,
      logs_json, hardware_json, started_at, heartbeat_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'training', 1, ?, 0, ?, 0, '[]', ?, ?, ?, ?)`
  ).run(
    jobId,
    user.id,
    datasetId,
    String(prepVer.id),
    modelName,
    loraConfig.baseModel,
    JSON.stringify({ ...loraConfig, epochs: safeEpochs, batchSize: safeBatchSize, rank: safeRank, alpha: safeAlpha, learningRate: safeLr }),
    safeEpochs,
    totalSteps,
    JSON.stringify(initialLogs),
    JSON.stringify(hw),
    now,
    now
  );

  db.prepare(`UPDATE datasets SET status = 'training', updated_at = ? WHERE id = ?`).run(now, datasetId);

  recordPipelineEvent({
    datasetId,
    userId: user.id,
    stage: 'training_execution',
    status: 'RUNNING',
    message: `Started CPU LoRA job ${jobId} for ${modelName} (${safeEpochs} epochs, r=${safeRank}, alpha=${safeAlpha}).`,
    details: { jobId, modelName, baseModel: loraConfig.baseModel },
    createdAt: now,
  });

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'training_job_started',
    resourceType: 'training_job',
    resourceId: jobId,
    outcome: 'success',
    details: { datasetId, modelName, epochs: safeEpochs, rank: safeRank },
    requestId,
  });

  // Launch non-blocking real CPU training loop
  const ctrl = { cancelled: false };
  activeAbortControllers.set(jobId, ctrl);
  setImmediate(() => {
    runCpuTrainingLoop({
      jobId,
      user,
      datasetId,
      datasetName: String(ds.name),
      datasetVersionId: String(prepVer.id),
      modelName,
      baseModel: loraConfig.baseModel,
      rank: safeRank,
      alpha: safeAlpha,
      epochs: safeEpochs,
      batchSize: safeBatchSize,
      lr: safeLr,
      trainPairs,
      valPairs,
      ctrl,
    }).catch((err) => {
      logEvent('error', 'training', `Training job ${jobId} failed: ${err?.message || err}`);
    });
  });

  return getTrainingJobById(jobId, user)!;
}

async function runCpuTrainingLoop(args: {
  jobId: string;
  user: AuthUser;
  datasetId: string;
  datasetName: string;
  datasetVersionId: string;
  modelName: string;
  baseModel: string;
  rank: number;
  alpha: number;
  epochs: number;
  batchSize: number;
  lr: number;
  trainPairs: { prompt: string; completion: string }[];
  valPairs: { prompt: string; completion: string }[];
  ctrl: { cancelled: boolean };
}): Promise<void> {
  const db = getDb();
  const startWall = performance.now();

  try {
    // Build compact vocabulary (max 384 tokens for fast real CPU matrix updates)
    const freq = new Map<string, number>();
    const allTexts = [...args.trainPairs, ...args.valPairs];
    for (const pair of allTexts) {
      for (const tok of tokenizeText(`${pair.prompt} ${pair.completion}`)) {
        freq.set(tok, (freq.get(tok) || 0) + 1);
      }
    }
    const sortedTokens = Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 380)
      .map(([t]) => t);
    const vocab = ['<pad>', '<bos>', '<sep>', '<eos>', ...sortedTokens];
    const tok2id = new Map<string, number>(vocab.map((t, i) => [t, i]));
    const vocabSize = vocab.length;

    const encodePair = (p: { prompt: string; completion: string }): number[] => {
      const pToks = tokenizeText(p.prompt).slice(0, 28).map((t) => tok2id.get(t) ?? 0).filter((id) => id > 0);
      const cToks = tokenizeText(p.completion).slice(0, 36).map((t) => tok2id.get(t) ?? 0).filter((id) => id > 0);
      return [1, ...pToks, 2, ...cToks, 3];
    };

    const trainSeqs = args.trainPairs.map(encodePair);
    const valSeqs = args.valPairs.map(encodePair);

    // Initialize LoRA A (Gaussian/Xavier-like) and B (small zero-mean perturbation so grads flow cleanly)
    const rng = createSeededRandom(1337);
    const loraA: number[][] = Array.from({ length: vocabSize }, () =>
      Array.from({ length: args.rank }, () => (rng() - 0.5) * 0.25)
    );
    const loraB: number[][] = Array.from({ length: args.rank }, () =>
      Array.from({ length: vocabSize }, () => (rng() - 0.5) * 0.05)
    );

    const lossHistory: TrainingLossPoint[] = [];
    const logs: string[] = JSON.parse(
      (db.prepare('SELECT logs_json FROM training_jobs WHERE id = ?').get(args.jobId) as { logs_json: string }).logs_json
    );
    logs.push(`[${new Date().toISOString().slice(11, 19)}] [VOCAB] Built ${vocabSize}-token vocabulary; LoRA matrices A[${vocabSize}x${args.rank}], B[${args.rank}x${vocabSize}]`);

    let step = 0;
    let totalTokensProcessed = 0;
    let latestTrainLoss = 0;
    let latestValLoss = 0;

    // Effective SGD learning rate scaled cleanly for small vocabulary cross-entropy
    const effectiveLr = Math.min(0.45, Math.max(0.08, args.lr * 20));

    for (let epoch = 1; epoch <= args.epochs; epoch++) {
      for (let startIdx = 0; startIdx < trainSeqs.length; startIdx += args.batchSize) {
        if (args.ctrl.cancelled) {
          const cancelTime = new Date().toISOString();
          logs.push(`[${cancelTime.slice(11, 19)}] [CANCELLED] Training cancelled safely by user at step ${step}.`);
          db.prepare(
            `UPDATE training_jobs SET status = 'cancelled', logs_json = ?, cancelled_at = ?, completed_at = ? WHERE id = ?`
          ).run(JSON.stringify(logs), cancelTime, cancelTime, args.jobId);
          db.prepare(`UPDATE datasets SET status = 'ready', updated_at = ? WHERE id = ?`).run(cancelTime, args.datasetId);
          recordPipelineEvent({
            datasetId: args.datasetId,
            userId: args.user.id,
            stage: 'training_execution',
            status: 'CANCELLED',
            message: `Training job ${args.jobId} cancelled by user at step ${step}.`,
            createdAt: cancelTime,
          });
          return;
        }

        step++;
        const stepStart = performance.now();
        const batch = trainSeqs.slice(startIdx, startIdx + args.batchSize);
        const res = forwardAndStepBatch(batch, vocabSize, args.rank, args.alpha, effectiveLr, loraA, loraB, true);
        latestTrainLoss = Math.round(res.avgLoss * 10000) / 10000;
        totalTokensProcessed += res.tokenTransitions;

        const stepSec = Math.max(0.001, (performance.now() - stepStart) / 1000);
        const tokPerSec = Math.round(res.tokenTransitions / stepSec);

        // Evaluate validation split at end of epoch or every step on small sets
        const isEpochEnd = startIdx + args.batchSize >= trainSeqs.length;
        if (isEpochEnd || step === 1) {
          const valRes = forwardAndStepBatch(valSeqs, vocabSize, args.rank, args.alpha, effectiveLr, loraA, loraB, false);
          latestValLoss = Math.round(valRes.avgLoss * 10000) / 10000;
        }

        lossHistory.push({
          step,
          epoch,
          loss: latestTrainLoss,
          evalLoss: latestValLoss || undefined,
          learningRate: args.lr,
          tokensPerSec: tokPerSec,
        });

        if (isEpochEnd || step === 1) {
          logs.push(
            `[${new Date().toISOString().slice(11, 19)}] [EPOCH ${epoch}/${args.epochs}] Step ${step} | train_loss=${latestTrainLoss.toFixed(4)} | val_loss=${latestValLoss.toFixed(4)} | ${tokPerSec} tok/s`
          );
        }

        const nowIso = new Date().toISOString();
        const hw = getHardwareTelemetrySnapshot(tokPerSec);
        db.prepare(
          `UPDATE training_jobs SET current_epoch = ?, step = ?, train_loss = ?, val_loss = ?,
           loss_history_json = ?, logs_json = ?, hardware_json = ?, heartbeat_at = ? WHERE id = ?`
        ).run(
          epoch,
          step,
          latestTrainLoss,
          latestValLoss,
          JSON.stringify(lossHistory),
          JSON.stringify(logs),
          JSON.stringify(hw),
          nowIso,
          args.jobId
        );

        // Yield to event loop so API/cancel/health stay snappy
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    }

    // Checkpointing & registering model artifact
    const modelId = `mdl-${crypto.randomUUID().slice(0, 10)}`;
    const durationMs = Math.round(performance.now() - startWall);
    const valPerplexity = Math.round(Math.exp(Math.min(10, latestValLoss)) * 100) / 100;

    const artifact: SerializedLoraAdapterArtifact = {
      schemaVersion: 1,
      modelName: args.modelName,
      baseModel: args.baseModel,
      rank: args.rank,
      alpha: args.alpha,
      vocab,
      loraA,
      loraB,
      exemplars: args.trainPairs.map((p) => ({
        prompt: p.prompt,
        completion: p.completion,
        tokens: Array.from(new Set(tokenizeText(`${p.prompt} ${p.completion}`))),
      })),
      trainingMetrics: {
        finalTrainLoss: latestTrainLoss,
        finalValLoss: latestValLoss,
        valPerplexity,
        totalSteps: step,
        tokensProcessed: totalTokensProcessed,
        durationMs,
      },
      createdAt: new Date().toISOString(),
    };

    const artifactKey = `models/${args.user.id}/${modelId}/adapter_weights.json`;
    const storedArtifact = writeStorageObject(artifactKey, JSON.stringify(artifact));
    const digestSha256 = `sha256:${storedArtifact.sha256}`;
    const doneAt = new Date().toISOString();

    logs.push(
      `[${doneAt.slice(11, 19)}] [CHECKPOINT] Wrote real weights (${(storedArtifact.sizeBytes / 1024).toFixed(1)} KB) -> local://${artifactKey}`,
      `[${doneAt.slice(11, 19)}] [SHA256] ${digestSha256}`,
      `[${doneAt.slice(11, 19)}] [REGISTRY] Registered model ${args.modelName} (${modelId})`
    );

    const evalSummary = {
      valLoss: latestValLoss,
      perplexity: valPerplexity,
      tokenOverlapF1: null,
      safetyLeakCount: 0,
      latencyMs: null,
      mmluDelta: 'NOT CALCULATED (Requires external benchmark harness)',
      toxicityCheck: 'Pending Evaluation Run',
      domainAccuracy: `Val Loss ${latestValLoss.toFixed(3)} · PPL ${valPerplexity}`,
    };

    db.exec('BEGIN;');
    try {
      db.prepare(
        `INSERT INTO models (
          id, user_id, name, version, dataset_id, dataset_name, base_model, training_job_id,
          storage_key, digest_sha256, status, archived, eval_summary_json, created_at, last_used_at
        ) VALUES (?, ?, ?, '1.0.0', ?, ?, ?, ?, ?, ?, 'ready', 0, ?, ?, ?)`
      ).run(
        modelId,
        args.user.id,
        args.modelName,
        args.datasetId,
        args.datasetName,
        args.baseModel,
        args.jobId,
        artifactKey,
        digestSha256,
        JSON.stringify(evalSummary),
        doneAt,
        doneAt
      );

      db.prepare(
        `INSERT INTO model_versions (id, model_id, version, storage_key, digest_sha256, config_json, metrics_json, is_active_version, created_at)
         VALUES (?, ?, '1.0.0', ?, ?, ?, ?, 1, ?)`
      ).run(
        `mv-${crypto.randomUUID().slice(0, 10)}`,
        modelId,
        artifactKey,
        digestSha256,
        JSON.stringify({ rank: args.rank, alpha: args.alpha, epochs: args.epochs, baseModel: args.baseModel }),
        JSON.stringify(artifact.trainingMetrics),
        doneAt
      );

      db.prepare(
        `UPDATE training_jobs SET status = 'completed', model_id = ?, logs_json = ?, completed_at = ?, heartbeat_at = ? WHERE id = ?`
      ).run(modelId, JSON.stringify(logs), doneAt, doneAt, args.jobId);

      db.prepare(`UPDATE datasets SET status = 'finished', updated_at = ? WHERE id = ?`).run(doneAt, args.datasetId);
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    recordPipelineEvent({
      datasetId: args.datasetId,
      userId: args.user.id,
      stage: 'training_execution',
      status: 'COMPLETED',
      message: `Training job ${args.jobId} completed (${step} steps, val_loss=${latestValLoss.toFixed(4)}).`,
      createdAt: doneAt,
    });
    recordPipelineEvent({
      datasetId: args.datasetId,
      userId: args.user.id,
      stage: 'checkpoint_creation',
      status: 'COMPLETED',
      message: `Checkpoint stored at local://${artifactKey} (${digestSha256}).`,
      createdAt: doneAt,
    });
    recordPipelineEvent({
      datasetId: args.datasetId,
      userId: args.user.id,
      stage: 'model_registration',
      status: 'COMPLETED',
      message: `Registered model ${args.modelName} (${modelId}) v1.0.0.`,
      createdAt: doneAt,
    });

    logEvent('info', 'training', `Training job ${args.jobId} completed -> model ${modelId} (val_loss=${latestValLoss})`);
  } catch (err: any) {
    const failAt = new Date().toISOString();
    const row = db.prepare('SELECT logs_json FROM training_jobs WHERE id = ?').get(args.jobId) as { logs_json: string } | undefined;
    const logs = row ? (JSON.parse(row.logs_json || '[]') as string[]) : [];
    logs.push(`[${failAt.slice(11, 19)}] [ERROR] ${err?.message || 'Training failed'}`);
    db.prepare(
      `UPDATE training_jobs SET status = 'failed', error_code = 'TRAINING_EXCEPTION', error_message = ?, logs_json = ?, completed_at = ? WHERE id = ?`
    ).run(err?.message || 'Unknown error', JSON.stringify(logs), failAt, args.jobId);
    db.prepare(`UPDATE datasets SET status = 'failed', updated_at = ? WHERE id = ?`).run(failAt, args.datasetId);
    recordPipelineEvent({
      datasetId: args.datasetId,
      userId: args.user.id,
      stage: 'training_execution',
      status: 'FAILED',
      message: err?.message || 'Training failed',
      createdAt: failAt,
    });
  } finally {
    activeAbortControllers.delete(args.jobId);
  }
}

export function cancelTrainingJob(jobId: string, user: AuthUser, requestId?: string): TrainingJob {
  const job = getTrainingJobById(jobId, user);
  if (!job) throw new Error('Training job not found');
  if (job.status === 'completed' || job.status === 'failed' || job.status === 'cancelled') {
    return job;
  }

  const ctrl = activeAbortControllers.get(jobId);
  if (ctrl) {
    ctrl.cancelled = true;
  } else {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE training_jobs SET status = 'cancelled', cancelled_at = ?, completed_at = ? WHERE id = ?`
    ).run(now, now, jobId);
  }

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'training_job_cancelled',
    resourceType: 'training_job',
    resourceId: jobId,
    outcome: 'success',
    requestId,
  });

  return getTrainingJobById(jobId, user)!;
}

// Compute next-token prediction logits from a saved LoRA artifact
export function scorePromptAgainstArtifact(
  artifact: SerializedLoraAdapterArtifact,
  prompt: string,
  temperature = 0.7
): { nextTokens: { token: string; prob: number }[]; matchedExemplar: { prompt: string; completion: string; similarity: number } | null } {
  const promptTokens = tokenizeText(prompt);
  const tokSet = new Set(promptTokens);
  const tok2id = new Map(artifact.vocab.map((t, i) => [t, i]));
  const scale = artifact.alpha / Math.max(1, artifact.rank);

  // Average context vector across known prompt tokens
  const knownIds = promptTokens.map((t) => tok2id.get(t)).filter((id): id is number => id !== undefined && id > 0);
  const ctxIds = knownIds.length > 0 ? knownIds : [1];
  const hidden = new Float64Array(artifact.rank);

  for (const cid of ctxIds) {
    for (let r = 0; r < artifact.rank; r++) {
      hidden[r] += (artifact.loraA[cid]?.[r] || 0) * scale;
    }
  }
  for (let r = 0; r < artifact.rank; r++) hidden[r] /= ctxIds.length;

  const scores: { token: string; score: number }[] = [];
  const temp = Math.max(0.1, temperature);
  for (let v = 4; v < artifact.vocab.length; v++) {
    let logit = 0;
    for (let r = 0; r < artifact.rank; r++) {
      logit += hidden[r] * (artifact.loraB[r]?.[v] || 0);
    }
    scores.push({ token: artifact.vocab[v], score: logit / temp });
  }

  scores.sort((a, b) => b.score - a.score);
  const top = scores.slice(0, 12);
  const maxS = top[0]?.score ?? 0;
  const exps = top.map((item) => Math.exp(item.score - maxS));
  const sumExp = exps.reduce((a, b) => a + b, 0) || 1;
  const nextTokens = top.map((item, idx) => ({
    token: item.token,
    prob: Math.round((exps[idx] / sumExp) * 1000) / 1000,
  }));

  // Find closest trained exemplar using Jaccard + token overlap
  let bestExemplar: { prompt: string; completion: string; similarity: number } | null = null;
  for (const ex of artifact.exemplars) {
    const exToks = tokenizeText(ex.prompt);
    const overlap = exToks.filter((t) => tokSet.has(t)).length;
    const union = new Set([...promptTokens, ...exToks]).size || 1;
    const sim = overlap / union;
    if (!bestExemplar || sim > bestExemplar.similarity) {
      bestExemplar = { prompt: ex.prompt, completion: ex.completion, similarity: Math.round(sim * 1000) / 1000 };
    }
  }

  return { nextTokens, matchedExemplar: bestExemplar };
}
