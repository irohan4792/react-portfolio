import { createNeonSql } from './neonClient.mjs';
import { getHeader } from './authService.mjs';

export const MAX_FAILED_ATTEMPTS = 5;
export const ATTEMPT_WINDOW_MINUTES = 15;
export const LOCKOUT_MINUTES = 15;
const GLOBAL_LOGIN_MAX_FAILURES = 20;

let securityTablesInitialized = false;

export async function ensureSecurityTables(sql) {
  if (securityTablesInitialized) return;

  await sql`
    CREATE TABLE IF NOT EXISTS admin_activity_logs (
      id SERIAL PRIMARY KEY,
      event_type TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('success', 'failure', 'blocked')),
      actor TEXT NOT NULL DEFAULT 'admin',
      ip_address TEXT,
      user_agent TEXT,
      method TEXT,
      path TEXT,
      details JSONB NOT NULL DEFAULT '{}'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS admin_rate_limits (
      limit_key TEXT PRIMARY KEY,
      failed_count INTEGER NOT NULL DEFAULT 0,
      first_failed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      locked_until TIMESTAMPTZ,
      last_totp_step BIGINT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_created
    ON admin_activity_logs (created_at DESC, id DESC)
  `;

  await sql`
    CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_type
    ON admin_activity_logs (event_type, created_at DESC)
  `;

  securityTablesInitialized = true;
}

export function extractRequestContext(event) {
  const headers = event?.headers || {};
  const nfIp = getHeader(headers, 'x-nf-client-connection-ip');
  const forwardedFor = getHeader(headers, 'x-forwarded-for');
  const clientIp = getHeader(headers, 'client-ip');

  const rawIp = nfIp || (forwardedFor ? forwardedFor.split(',')[0].trim() : '') || clientIp || 'unknown';
  const ipAddress = String(rawIp).slice(0, 64);

  const rawUa = getHeader(headers, 'user-agent') || 'unknown';
  const userAgent = String(rawUa).slice(0, 300);

  const country = getHeader(headers, 'x-country') || undefined;
  const referer = getHeader(headers, 'referer') || undefined;

  return {
    ipAddress,
    userAgent,
    method: event?.httpMethod || 'GET',
    path: event?.path || '/',
    country,
    referer: referer ? String(referer).slice(0, 300) : undefined,
  };
}

export async function checkLoginRateLimit(databaseUrl, ipAddress) {
  if (!databaseUrl) return { allowed: true };

  const sql = createNeonSql(databaseUrl);
  await ensureSecurityTables(sql);

  const ipKey = `login:ip:${ipAddress || 'unknown'}`;
  const rows = await sql`
    SELECT limit_key, failed_count, locked_until
    FROM admin_rate_limits
    WHERE limit_key IN (${ipKey}, 'login:global')
      AND locked_until IS NOT NULL
      AND locked_until > NOW()
    ORDER BY locked_until DESC
    LIMIT 1
  `;

  if (rows.length > 0) {
    const lockedUntil = new Date(rows[0].locked_until);
    const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - Date.now()) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
      lockedUntil: lockedUntil.toISOString(),
    };
  }

  return { allowed: true };
}

export async function isTotpStepReplayed(databaseUrl, matchedStep) {
  if (!databaseUrl) return false;
  const sql = createNeonSql(databaseUrl);
  await ensureSecurityTables(sql);

  const rows = await sql`
    SELECT last_totp_step
    FROM admin_rate_limits
    WHERE limit_key = 'totp:global'
    LIMIT 1
  `;

  if (rows.length === 0 || rows[0].last_totp_step === null) return false;
  return BigInt(matchedStep) <= BigInt(rows[0].last_totp_step);
}

async function incrementRateLimitKey(sql, limitKey, threshold) {
  const rows = await sql`
    INSERT INTO admin_rate_limits (limit_key, failed_count, first_failed_at, locked_until, updated_at)
    VALUES (${limitKey}, 1, NOW(), NULL, NOW())
    ON CONFLICT (limit_key) DO UPDATE SET
      failed_count = CASE
        WHEN admin_rate_limits.first_failed_at < NOW() - (${ATTEMPT_WINDOW_MINUTES}::int * INTERVAL '1 minute')
          THEN 1
        ELSE admin_rate_limits.failed_count + 1
      END,
      first_failed_at = CASE
        WHEN admin_rate_limits.first_failed_at < NOW() - (${ATTEMPT_WINDOW_MINUTES}::int * INTERVAL '1 minute')
          THEN NOW()
        ELSE admin_rate_limits.first_failed_at
      END,
      locked_until = CASE
        WHEN (
          CASE
            WHEN admin_rate_limits.first_failed_at < NOW() - (${ATTEMPT_WINDOW_MINUTES}::int * INTERVAL '1 minute')
              THEN 1
            ELSE admin_rate_limits.failed_count + 1
          END
        ) >= ${threshold}::int
          THEN NOW() + (${LOCKOUT_MINUTES}::int * INTERVAL '1 minute')
        ELSE NULL
      END,
      updated_at = NOW()
    RETURNING failed_count, locked_until
  `;
  return rows[0];
}

export async function recordFailedLogin(databaseUrl, ipAddress) {
  if (!databaseUrl) return { failedCount: 0, remainingAttempts: MAX_FAILED_ATTEMPTS, lockedUntil: null };

  const sql = createNeonSql(databaseUrl);
  await ensureSecurityTables(sql);

  const ipKey = `login:ip:${ipAddress || 'unknown'}`;
  const [ipRow] = await Promise.all([
    incrementRateLimitKey(sql, ipKey, MAX_FAILED_ATTEMPTS),
    incrementRateLimitKey(sql, 'login:global', GLOBAL_LOGIN_MAX_FAILURES),
  ]);

  const failedCount = Number(ipRow?.failed_count || 0);
  const lockedUntil = ipRow?.locked_until ? new Date(ipRow.locked_until).toISOString() : null;
  const remainingAttempts = Math.max(0, MAX_FAILED_ATTEMPTS - failedCount);

  return { failedCount, remainingAttempts, lockedUntil };
}

export async function clearLoginRateLimit(databaseUrl, ipAddress, matchedTotpStep) {
  if (!databaseUrl) return;

  const sql = createNeonSql(databaseUrl);
  await ensureSecurityTables(sql);

  const ipKey = `login:ip:${ipAddress || 'unknown'}`;
  await Promise.all([
    sql`DELETE FROM admin_rate_limits WHERE limit_key IN (${ipKey}, 'login:global')`,
    sql`
      INSERT INTO admin_rate_limits (limit_key, failed_count, last_totp_step, updated_at)
      VALUES ('totp:global', 0, ${String(matchedTotpStep)}, NOW())
      ON CONFLICT (limit_key) DO UPDATE SET
        last_totp_step = EXCLUDED.last_totp_step,
        updated_at = NOW()
    `,
  ]);
}

export async function logAdminActivity(
  databaseUrl,
  { eventType, status, actor = 'admin', context = {}, details = {} }
) {
  if (!databaseUrl) return;

  try {
    const sql = createNeonSql(databaseUrl);
    await ensureSecurityTables(sql);

    const enrichedDetails = {
      ...details,
      ...(context.country ? { country: context.country } : {}),
    };

    await sql`
      INSERT INTO admin_activity_logs (
        event_type, status, actor, ip_address, user_agent, method, path, details, created_at
      ) VALUES (
        ${eventType},
        ${status},
        ${actor},
        ${context.ipAddress || null},
        ${context.userAgent || null},
        ${context.method || null},
        ${context.path || null},
        ${JSON.stringify(enrichedDetails)}::jsonb,
        NOW()
      )
    `;
  } catch (err) {
    console.error('Failed to write admin activity log:', err);
  }
}

export async function fetchAdminActivityLogs(databaseUrl, { category = 'all', limit = 100 } = {}) {
  const sql = createNeonSql(databaseUrl);
  await ensureSecurityTables(sql);

  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 100));

  let eventTypes = null;
  if (category === 'security') {
    eventTypes = ['login_success', 'login_failed', 'login_blocked', 'logout', 'unauthorized_access'];
  } else if (category === 'portfolio') {
    eventTypes = ['portfolio_updated'];
  } else if (category === 'media') {
    eventTypes = ['media_uploaded', 'media_deleted'];
  }

  const [logs, statsRows, lockRows] = await Promise.all([
    eventTypes
      ? sql`
          SELECT id, event_type, status, actor, ip_address, user_agent, method, path, details, created_at
          FROM admin_activity_logs
          WHERE event_type = ANY(${eventTypes}::text[])
          ORDER BY created_at DESC, id DESC
          LIMIT ${safeLimit}::int
        `
      : sql`
          SELECT id, event_type, status, actor, ip_address, user_agent, method, path, details, created_at
          FROM admin_activity_logs
          ORDER BY created_at DESC, id DESC
          LIMIT ${safeLimit}::int
        `,
    sql`
      SELECT
        COUNT(*)::int AS total_events,
        COUNT(*) FILTER (
          WHERE event_type = 'login_success' AND created_at > NOW() - INTERVAL '7 days'
        )::int AS logins_7d,
        COUNT(*) FILTER (
          WHERE status IN ('failure', 'blocked') AND created_at > NOW() - INTERVAL '24 hours'
        )::int AS failed_24h,
        COUNT(*) FILTER (
          WHERE event_type IN ('portfolio_updated', 'media_uploaded', 'media_deleted')
            AND created_at > NOW() - INTERVAL '30 days'
        )::int AS changes_30d
      FROM admin_activity_logs
    `,
    sql`
      SELECT COUNT(*)::int AS active_lockouts
      FROM admin_rate_limits
      WHERE locked_until IS NOT NULL AND locked_until > NOW()
    `,
  ]);

  const s = statsRows[0] || {};
  return {
    stats: {
      totalEvents: Number(s.total_events || 0),
      logins7d: Number(s.logins_7d || 0),
      failed24h: Number(s.failed_24h || 0),
      changes30d: Number(s.changes_30d || 0),
      activeLockouts: Number(lockRows[0]?.active_lockouts || 0),
    },
    logs: logs.map((row) => ({
      id: row.id,
      eventType: row.event_type,
      status: row.status,
      actor: row.actor,
      ipAddress: row.ip_address,
      userAgent: row.user_agent,
      method: row.method,
      path: row.path,
      details: row.details || {},
      createdAt: row.created_at,
    })),
  };
}
