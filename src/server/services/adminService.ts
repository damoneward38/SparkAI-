import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { checkDbHealth, getDb } from '../db/connection.ts';
import { getDiskMetrics, getExternalS3ConfigStatus, resolveSafeBackupPath } from '../storage.ts';
import { getErrorCountLast24h, getRecentLogs } from '../logger.ts';
import { writeAuditLog } from '../auth.ts';
import type { AuthUser, SystemServiceStatus } from '../../types/index.ts';

export function getPublicHealthReport() {
  const dbHealth = checkDbHealth();
  return {
    status: dbHealth.healthy ? 'ok' : 'degraded',
    engine: 'SparkAI',
    hebrewName: 'זַהַר‑איי',
    uptimeSeconds: Math.floor(process.uptime()),
    database: dbHealth.healthy ? 'HEALTHY' : 'DEGRADED',
    timestamp: new Date().toISOString(),
  };
}

export function getDetailedSystemHealth(): {
  status: 'HEALTHY' | 'DEGRADED';
  uptimeSeconds: number;
  memory: { totalMb: number; freeMb: number; processRssMb: number };
  disk: { availableGb: number; totalGb: number };
  database: { healthy: boolean; latencyMs: number; tablesCount: number };
  jobs: { active: number; completed: number; failed: number; cancelled: number };
  counts: { users: number; datasets: number; models: number; deploymentsActive: number };
  errorsLast24h: number;
  lastBackupAt: string | null;
  services: SystemServiceStatus[];
} {
  const dbHealth = checkDbHealth();
  const db = getDb();
  const disk = getDiskMetrics();
  const s3Status = getExternalS3ConfigStatus();

  const jobCounts = { active: 0, completed: 0, failed: 0, cancelled: 0 };
  const rows = db.prepare('SELECT status, COUNT(*) as cnt FROM training_jobs GROUP BY status').all() as {
    status: string;
    cnt: number;
  }[];
  for (const r of rows) {
    if (['queued', 'validating', 'training', 'checkpointing', 'evaluating'].includes(r.status)) {
      jobCounts.active += r.cnt;
    } else if (r.status === 'completed') {
      jobCounts.completed += r.cnt;
    } else if (r.status === 'failed') {
      jobCounts.failed += r.cnt;
    } else if (r.status === 'cancelled') {
      jobCounts.cancelled += r.cnt;
    }
  }

  const usersCnt = (db.prepare('SELECT COUNT(*) as c FROM users').get() as { c: number }).c;
  const dsCnt = (db.prepare('SELECT COUNT(*) as c FROM datasets').get() as { c: number }).c;
  const mdlCnt = (db.prepare('SELECT COUNT(*) as c FROM models').get() as { c: number }).c;
  const depActiveCnt = (db.prepare("SELECT COUNT(*) as c FROM deployments WHERE status = 'ACTIVE'").get() as { c: number }).c;
  const lastBackupRow = db.prepare('SELECT created_at FROM system_backups ORDER BY created_at DESC LIMIT 1').get() as
    | { created_at: string }
    | undefined;

  const services: SystemServiceStatus[] = [
    {
      name: 'SQLite Persistent DB',
      status: dbHealth.healthy ? 'HEALTHY' : 'DEGRADED',
      details: `${dbHealth.tablesCount} tables · ${dbHealth.latencyMs}ms query latency`,
    },
    {
      name: 'Local Disk Object Storage',
      status: 'HEALTHY',
      details: `${(disk.availableBytes / (1024 * 1024 * 1024)).toFixed(1)} GB free`,
    },
    {
      name: 'CPU LoRA Training Engine',
      status: 'HEALTHY',
      details: `${os.cpus().length} CPU cores · Node ${process.version}`,
    },
    {
      name: 'NVIDIA CUDA GPU Worker',
      status: process.env.EXTERNAL_TRAINER_URL ? 'HEALTHY' : 'NOT AVAILABLE',
      details: process.env.EXTERNAL_TRAINER_URL ? 'External trainer configured' : 'No local GPU / NVIDIA driver in runtime',
    },
    {
      name: 'Ollama Local Server',
      status: process.env.OLLAMA_BASE_URL ? 'HEALTHY' : 'NOT CONFIGURED',
      details: process.env.OLLAMA_BASE_URL || 'OLLAMA_BASE_URL not set',
    },
    {
      name: 'PostgreSQL / Redis Queue',
      status: process.env.DATABASE_URL && process.env.REDIS_URL ? 'HEALTHY' : 'NOT CONFIGURED',
      details: 'Optional external Postgres/Redis for multi-node container deploys',
    },
    {
      name: 'AWS S3 Object Bucket',
      status: s3Status.configured ? 'HEALTHY' : 'NOT CONFIGURED',
      details: s3Status.configured ? `Bucket: ${s3Status.bucket}` : 'Using local disk storage (.sparkai-data/storage)',
    },
    {
      name: 'Stripe Checkout & Webhooks',
      status: process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET ? 'HEALTHY' : 'NOT CONFIGURED',
      details: process.env.STRIPE_SECRET_KEY ? 'Stripe credentials loaded' : 'Dev Test Mode available separately',
    },
    {
      name: 'Gemini External Inference (Opt-In)',
      status: process.env.GEMINI_API_KEY ? 'HEALTHY' : 'NOT CONFIGURED',
      details: process.env.GEMINI_API_KEY ? 'Server key present (requires explicit user opt-in per call)' : 'GEMINI_API_KEY not set',
    },
  ];

  return {
    status: dbHealth.healthy ? 'HEALTHY' : 'DEGRADED',
    uptimeSeconds: Math.floor(process.uptime()),
    memory: {
      totalMb: Math.round(os.totalmem() / (1024 * 1024)),
      freeMb: Math.round(os.freemem() / (1024 * 1024)),
      processRssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
    },
    disk: {
      availableGb: Math.round((disk.availableBytes / (1024 * 1024 * 1024)) * 10) / 10,
      totalGb: Math.round((disk.totalBytes / (1024 * 1024 * 1024)) * 10) / 10,
    },
    database: dbHealth,
    jobs: jobCounts,
    counts: { users: usersCnt, datasets: dsCnt, models: mdlCnt, deploymentsActive: depActiveCnt },
    errorsLast24h: getErrorCountLast24h(),
    lastBackupAt: lastBackupRow?.created_at || null,
    services,
  };
}

export function createDatabaseBackup(user: AuthUser, requestId?: string) {
  const db = getDb();
  const id = `bkp-${crypto.randomUUID().slice(0, 10)}`;
  const filename = `sparkai-backup-${Date.now()}.db`;
  const targetPath = resolveSafeBackupPath(filename);

  // SQLite VACUUM INTO creates an atomic, consistent standalone backup database file
  const escaped = targetPath.replace(/'/g, "''");
  db.exec(`VACUUM INTO '${escaped}'`);

  const buf = fs.readFileSync(targetPath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO system_backups (id, file_path, sha256, size_bytes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, filename, sha256, buf.length, user.email, now);

  writeAuditLog({
    userId: user.id,
    actorEmail: user.email,
    action: 'system_backup_created',
    resourceType: 'backup',
    resourceId: id,
    outcome: 'success',
    details: { filename, sizeBytes: buf.length, sha256 },
    requestId,
  });

  return { id, filePath: filename, sha256, sizeBytes: buf.length, createdBy: user.email, createdAt: now };
}

export function verifyBackupIntegrity(backupId: string): {
  valid: boolean;
  sha256Matches: boolean;
  sqliteIntegrityOk: boolean;
  tablesCount: number;
} {
  const db = getDb();
  const row = db.prepare('SELECT * FROM system_backups WHERE id = ?').get(backupId) as Record<string, unknown> | undefined;
  if (!row) throw new Error('Backup not found');

  const fullPath = resolveSafeBackupPath(String(row.file_path));
  if (!fs.existsSync(fullPath)) {
    return { valid: false, sha256Matches: false, sqliteIntegrityOk: false, tablesCount: 0 };
  }

  const buf = fs.readFileSync(fullPath);
  const actualSha = crypto.createHash('sha256').update(buf).digest('hex');
  const sha256Matches = actualSha === String(row.sha256);

  const checkDb = new DatabaseSync(fullPath, { readOnly: true });
  try {
    const integrity = checkDb.prepare('PRAGMA integrity_check').get() as { integrity_check: string };
    const cnt = checkDb.prepare("SELECT COUNT(*) as c FROM sqlite_master WHERE type='table'").get() as { c: number };
    const sqliteIntegrityOk = integrity.integrity_check === 'ok';
    return {
      valid: sha256Matches && sqliteIntegrityOk,
      sha256Matches,
      sqliteIntegrityOk,
      tablesCount: cnt.c,
    };
  } finally {
    checkDb.close();
  }
}

export function listBackupsAndAudits() {
  const db = getDb();
  const backups = db.prepare('SELECT * FROM system_backups ORDER BY created_at DESC LIMIT 20').all();
  const auditLogs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all();
  const users = db
    .prepare('SELECT id, email, name, role, plan, organization, license_mode, is_active, created_at FROM users ORDER BY created_at DESC')
    .all();
  const recentLogs = getRecentLogs(80);
  return { backups, auditLogs, users, recentLogs };
}
