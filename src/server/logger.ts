import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface LogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  requestId?: string;
  component: string;
  message: string;
  meta?: Record<string, unknown>;
}

const MAX_LOGS = 300;
const logBuffer: LogEntry[] = [];

const SECRET_KEY_PATTERN = /(password|passcode|token|secret|authorization|cookie|apiKey|api_key|stripe|signature)/i;
const VALUE_SECRET_PATTERNS = [
  /sk-[a-zA-Z0-9_-]{12,}/g,
  /spk_live_[a-zA-Z0-9_-]{8,}/g,
  /ghp_[a-zA-Z0-9_-]{12,}/g,
  /AKIA[0-9A-Z]{12,}/g,
  /AIza[0-9A-Za-z_-]{20,}/g,
  /Bearer\s+[A-Za-z0-9._-]{10,}/gi,
];

export function redactString(input: string): string {
  let out = input;
  for (const pat of VALUE_SECRET_PATTERNS) {
    out = out.replace(pat, '[REDACTED_SECRET]');
  }
  return out;
}

export function redactObject(value: unknown, depth = 0): unknown {
  if (depth > 6) return '[TRUNCATED]';
  if (typeof value === 'string') return redactString(value);
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 50).map((item) => redactObject(item, depth + 1));

  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEY_PATTERN.test(k)) {
      result[k] = '[REDACTED]';
    } else {
      result[k] = redactObject(v, depth + 1);
    }
  }
  return result;
}

export function logEvent(
  level: 'info' | 'warn' | 'error',
  component: string,
  message: string,
  meta?: Record<string, unknown>,
  requestId?: string
): void {
  const entry: LogEntry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    level,
    requestId,
    component,
    message: redactString(message),
    meta: meta ? (redactObject(meta) as Record<string, unknown>) : undefined,
  };
  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOGS) {
    logBuffer.shift();
  }
  if (process.env.NODE_ENV !== 'test') {
    const line = `[${entry.timestamp}] [${level.toUpperCase()}] [${component}]${requestId ? ` [${requestId}]` : ''} ${entry.message}`;
    if (level === 'error') console.error(line);
    else if (level === 'warn') console.warn(line);
    else console.log(line);
  }
}

export function getRecentLogs(limit = 100): LogEntry[] {
  return logBuffer.slice(-limit).reverse();
}

export function getErrorCountLast24h(): number {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  return logBuffer.filter((e) => e.level === 'error' && Date.parse(e.timestamp) >= cutoff).length;
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const headerId = req.headers['x-request-id'];
  const requestId =
    typeof headerId === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(headerId)
      ? headerId
      : crypto.randomUUID().slice(0, 12);
  (req as Request & { requestId?: string }).requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
