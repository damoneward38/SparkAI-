import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getDb } from './db/connection.ts';
import { logEvent } from './logger.ts';
import type { AuthUser, PlanTier, UserRole } from '../types/index.ts';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  authSource?: 'session' | 'api_key';
  sessionToken?: string;
  requestId?: string;
}

const SESSION_COOKIE_NAME = 'sparkai_session';
const SESSION_TTL_HOURS = 24 * 7; // 7 days

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) out[key] = decodeURIComponent(val);
  }
  return out;
}

function isHttpsRequest(req?: Request): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  if (process.env.APP_URL?.startsWith('https://')) return true;
  if (!req) return false;
  if (req.secure || req.protocol === 'https') return true;
  const fwdProto = req.headers['x-forwarded-proto'];
  if (typeof fwdProto === 'string' && fwdProto.split(',')[0]?.trim().toLowerCase() === 'https') {
    return true;
  }
  return false;
}

export function setSessionCookie(res: Response, token: string, req?: Request): void {
  const maxAgeSec = SESSION_TTL_HOURS * 3600;
  // Emit HttpOnly; Secure; SameSite=None; Partitioned for iframe compatibility over HTTPS; fallback on HTTP localhost
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(res: Response, req?: Request): void {
  const isHttps = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function mapDbUser(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role as UserRole,
    plan: row.plan as PlanTier,
    organization: String(row.organization),
    licenseKey: row.license_key ? String(row.license_key) : null,
    licenseMode: row.license_mode ? (String(row.license_mode) as AuthUser['licenseMode']) : null,
    createdAt: String(row.created_at),
  };
}

export function writeAuditLog(params: {
  userId?: string | null;
  actorEmail?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  outcome: 'success' | 'denied' | 'error';
  details?: Record<string, unknown>;
  ipAddress?: string;
  requestId?: string;
}): void {
  try {
    const db = getDb();
    db.prepare(
      `INSERT INTO audit_logs (id, user_id, actor_email, action, resource_type, resource_id, outcome, details_json, ip_address, request_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      params.userId || null,
      params.actorEmail || null,
      params.action,
      params.resourceType,
      params.resourceId || null,
      params.outcome,
      JSON.stringify(params.details || {}),
      params.ipAddress || null,
      params.requestId || null,
      new Date().toISOString()
    );
  } catch (err) {
    logEvent('warn', 'audit', `Failed to persist audit log: ${String(err)}`);
  }
}

export function createSessionForUser(userId: string, req?: Request): { token: string; expiresAt: string } {
  const db = getDb();
  const token = `spk_sess_${crypto.randomBytes(32).toString('hex')}`;
  const tokenHash = hashToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at, last_seen_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    tokenHash,
    expiresAt,
    now.toISOString(),
    now.toISOString(),
    req?.ip || null,
    (req?.headers['user-agent'] || '').slice(0, 200)
  );

  return { token, expiresAt };
}

export function resolveAuthFromRequest(req: AuthenticatedRequest): AuthUser | null {
  const db = getDb();
  const authHeader = req.headers.authorization;
  let bearerToken: string | null = null;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    bearerToken = authHeader.slice(7).trim();
  }

  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME] || null;
  const candidateToken = bearerToken || cookieToken;

  if (!candidateToken) return null;

  const tokenHash = hashToken(candidateToken);
  const nowIso = new Date().toISOString();

  // Check API key first if prefix matches spk_live_
  if (candidateToken.startsWith('spk_live_')) {
    const keyRow = db
      .prepare(
        `SELECT ak.id as key_id, u.* FROM api_keys ak
         JOIN users u ON u.id = ak.user_id
         WHERE ak.key_hash = ? AND ak.revoked_at IS NULL AND u.is_active = 1`
      )
      .get(tokenHash) as Record<string, unknown> | undefined;

    if (!keyRow) return null;
    db.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?').run(nowIso, String(keyRow.key_id));
    req.authSource = 'api_key';
    return mapDbUser(keyRow);
  }

  // Verify session token
  const sessRow = db
    .prepare(
      `SELECT s.id as session_id, s.expires_at, u.* FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.revoked_at IS NULL AND u.is_active = 1`
    )
    .get(tokenHash) as Record<string, unknown> | undefined;

  if (!sessRow) return null;
  if (String(sessRow.expires_at) <= nowIso) {
    return null;
  }

  db.prepare('UPDATE sessions SET last_seen_at = ? WHERE id = ?').run(nowIso, String(sessRow.session_id));
  req.authSource = 'session';
  req.sessionToken = candidateToken;
  return mapDbUser(sessRow);
}

export function attachOptionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const user = resolveAuthFromRequest(req);
  if (user) {
    req.user = user;
  }
  next();
}

function resolveAllowedOriginHosts(req: Request): Set<string> {
  const allowed = new Set<string>();
  const reqHost = req.get('host');
  if (reqHost) allowed.add(reqHost.toLowerCase());
  const envUrl = process.env.APP_URL;
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      allowed.add(new URL(envUrl).host.toLowerCase());
    } catch {
      // ignore invalid APP_URL
    }
  }
  return allowed;
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = resolveAuthFromRequest(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // Strict CSRF check for cookie-authenticated mutations when no Authorization Bearer token was provided
  const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
  const usedCookieOnly = !req.headers.authorization && Boolean(parseCookies(req.headers.cookie)[SESSION_COOKIE_NAME]);
  if (isMutation && usedCookieOnly) {
    const secFetchSite = req.headers['sec-fetch-site'];
    if (typeof secFetchSite === 'string' && secFetchSite === 'cross-site') {
      res.status(403).json({ error: 'Cross-site cookie mutation blocked.' });
      return;
    }

    const allowedHosts = resolveAllowedOriginHosts(req);
    const origin = req.headers.origin;
    const referer = req.headers.referer;

    if (typeof origin === 'string') {
      try {
        const originHost = new URL(origin).host.toLowerCase();
        if (!allowedHosts.has(originHost)) {
          res.status(403).json({ error: 'Cross-origin mutation blocked.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Origin header.' });
        return;
      }
    } else if (typeof referer === 'string') {
      try {
        const refHost = new URL(referer).host.toLowerCase();
        if (!allowedHosts.has(refHost)) {
          res.status(403).json({ error: 'Cross-origin Referer blocked.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid Referer header.' });
        return;
      }
    } else if (secFetchSite !== 'same-origin') {
      res.status(403).json({ error: 'Origin or Referer header required for cookie-authenticated mutations.' });
      return;
    }
  }

  req.user = user;
  next();
}

export function requireRole(allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      writeAuditLog({
        userId: req.user.id,
        actorEmail: req.user.email,
        action: 'rbac_denied',
        resourceType: 'endpoint',
        resourceId: req.path,
        outcome: 'denied',
        details: { requiredRoles: allowedRoles, actualRole: req.user.role },
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      res.status(403).json({ error: `Forbidden: requires role (${allowedRoles.join(' or ')})` });
      return;
    }
    next();
  };
}

export function assertOwnership(ownerId: string, user: AuthUser): boolean {
  return ownerId === user.id || user.role === 'admin';
}

// Fixed-window in-memory rate limiter with periodic expired bucket pruning
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(bucketName: string, maxRequests: number, windowMs: number) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (process.env.DISABLE_RATE_LIMIT === 'true') {
      next();
      return;
    }
    const now = Date.now();
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets.entries()) {
        if (v.resetAt <= now) rateBuckets.delete(k);
      }
    }
    const actorKey = `${bucketName}:${req.user?.id || req.ip || 'anon'}`;
    const current = rateBuckets.get(actorKey);
    if (!current || current.resetAt <= now) {
      rateBuckets.set(actorKey, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (current.count >= maxRequests) {
      const retrySec = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retrySec));
      res.status(429).json({ error: `Rate limit exceeded for ${bucketName}. Try again in ${retrySec}s.` });
      return;
    }
    current.count += 1;
    next();
  };
}

export function resetRateLimitsForTests(): void {
  rateBuckets.clear();
}
