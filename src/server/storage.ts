import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export function getDataRoot(): string {
  return path.resolve(process.cwd(), process.env.SPARKAI_DATA_DIR || '.sparkai-data');
}

export function getStorageRoot(): string {
  return path.join(getDataRoot(), 'storage');
}

export function getBackupsRoot(): string {
  return path.join(getDataRoot(), 'backups');
}

export function ensureDirectories(): void {
  for (const dir of [getDataRoot(), getStorageRoot(), getBackupsRoot()]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function resolveSafeStoragePath(relativeKey: string): string {
  ensureDirectories();
  const baseDir = getStorageRoot();
  const sanitized = relativeKey.replace(/^\/+/, '');
  const resolved = path.resolve(baseDir, sanitized);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    throw new Error(`Invalid storage key path traversal attempt: ${relativeKey}`);
  }
  return resolved;
}

export function resolveSafeBackupPath(filename: string): string {
  ensureDirectories();
  const baseDir = getBackupsRoot();
  const safeName = path.basename(filename);
  const resolved = path.resolve(baseDir, safeName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error(`Invalid backup filename: ${filename}`);
  }
  return resolved;
}

export function computeSha256(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function computeFileSha256(relativeKey: string): string {
  const fullPath = resolveSafeStoragePath(relativeKey);
  const buf = fs.readFileSync(fullPath);
  return computeSha256(buf);
}

export function writeStorageObject(relativeKey: string, data: Buffer | string): { fullPath: string; sha256: string; sizeBytes: number } {
  const fullPath = resolveSafeStoragePath(relativeKey);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  const buf = typeof data === 'string' ? Buffer.from(data, 'utf-8') : data;
  fs.writeFileSync(fullPath, buf);
  return {
    fullPath,
    sha256: computeSha256(buf),
    sizeBytes: buf.length,
  };
}

export function readStorageObject(relativeKey: string): Buffer {
  const fullPath = resolveSafeStoragePath(relativeKey);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Storage object not found: ${relativeKey}`);
  }
  return fs.readFileSync(fullPath);
}

export function storageObjectExists(relativeKey: string): boolean {
  try {
    const fullPath = resolveSafeStoragePath(relativeKey);
    return fs.existsSync(fullPath);
  } catch {
    return false;
  }
}

export function deleteStoragePrefix(relativePrefix: string): void {
  const fullPath = resolveSafeStoragePath(relativePrefix);
  if (fs.existsSync(fullPath)) {
    fs.rmSync(fullPath, { recursive: true, force: true });
  }
}

export function getDiskMetrics(): { availableBytes: number; totalBytes: number } {
  ensureDirectories();
  try {
    const stats = fs.statfsSync(getDataRoot());
    return {
      availableBytes: stats.bavail * stats.bsize,
      totalBytes: stats.blocks * stats.bsize,
    };
  } catch {
    return { availableBytes: 0, totalBytes: 0 };
  }
}

export function getExternalS3ConfigStatus(): { configured: boolean; bucket: string | null; region: string | null } {
  const bucket = process.env.AWS_S3_BUCKET || null;
  const hasCreds = Boolean(process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY);
  return {
    configured: Boolean(bucket && hasCreds),
    bucket,
    region: process.env.AWS_REGION || null,
  };
}
