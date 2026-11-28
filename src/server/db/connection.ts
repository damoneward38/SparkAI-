import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { applyMigrations, CURRENT_SCHEMA_VERSION } from './migrations.ts';
export { CURRENT_SCHEMA_VERSION };
import { ensureDirectories, getDataRoot } from '../storage.ts';
import { logEvent } from '../logger.ts';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

export function getDbPath(): string {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.env.DATABASE_PATH);
  }
  ensureDirectories();
  return path.join(getDataRoot(), 'sparkai.db');
}

export function verifyMigrationsOnDisposableDb(): void {
  const tmpPath = path.join(os.tmpdir(), `sparkai-mig-check-${process.pid}-${Date.now()}.db`);
  const tmpDb = new DatabaseSync(tmpPath);
  try {
    tmpDb.exec('PRAGMA foreign_keys = ON;');
    applyMigrations(tmpDb);
  } finally {
    tmpDb.close();
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(tmpPath + suffix)) {
        fs.rmSync(tmpPath + suffix, { force: true });
      }
    }
  }
}

export function getDb(): DatabaseSync {
  const targetPath = getDbPath();
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  verifyMigrationsOnDisposableDb();

  const db = new DatabaseSync(targetPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  const applied = applyMigrations(db);
  if (applied.length > 0) {
    logEvent('info', 'db', `Applied database migrations: ${applied.join(', ')}`);
  }

  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

export function closeDb(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}

export function checkDbHealth(): { healthy: boolean; latencyMs: number; tablesCount: number; error?: string } {
  const start = performance.now();
  try {
    const db = getDb();
    const row = db.prepare("SELECT COUNT(*) as cnt FROM sqlite_master WHERE type='table'").get() as { cnt: number };
    return {
      healthy: true,
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
      tablesCount: row.cnt,
    };
  } catch (err: any) {
    return {
      healthy: false,
      latencyMs: Math.round((performance.now() - start) * 100) / 100,
      tablesCount: 0,
      error: err?.message || 'Unknown SQLite error',
    };
  }
}
