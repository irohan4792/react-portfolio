import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  createSessionToken,
  getAdminSessionFromEvent,
  isAuthConfigured,
  verifyAdminCredentials,
  verifySameOrigin,
} from './_lib/authService.mjs';
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  extractRequestContext,
  isTotpStepReplayed,
  logAdminActivity,
  recordFailedLogin,
} from './_lib/activityService.mjs';

const PRIVATE_JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export async function handler(event) {
  const databaseUrl = process.env.DATABASE_URL;
  const context = extractRequestContext(event);

  if (event.httpMethod === 'GET') {
    const configured = isAuthConfigured();
    const sessionCheck = getAdminSessionFromEvent(event);
    const rateCheck = databaseUrl
      ? await checkLoginRateLimit(databaseUrl, context.ipAddress).catch(() => ({ allowed: true }))
      : { allowed: true };

    return {
      statusCode: 200,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({
        authenticated: Boolean(sessionCheck.ok),
        configured,
        missingConfig: !process.env.ADMIN_PASSWORD
          ? 'ADMIN_PASSWORD'
          : !process.env.ADMIN_TOTP_SECRET
            ? 'ADMIN_TOTP_SECRET'
            : null,
        session: sessionCheck.ok
          ? {
              jti: sessionCheck.session.jti,
              expiresAt: new Date(sessionCheck.session.exp * 1000).toISOString(),
            }
          : null,
        rateLimited: !rateCheck.allowed,
        lockedUntil: rateCheck.lockedUntil || null,
        retryAfterSeconds: rateCheck.retryAfterSeconds || 0,
      }),
    };
  }

  const originCheck = verifySameOrigin(event);
  if (!originCheck.ok) {
    await logAdminActivity(databaseUrl, {
      eventType: 'unauthorized_access',
      status: 'blocked',
      context,
      details: { reason: originCheck.reason },
    });
    return {
      statusCode: originCheck.status,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({ error: originCheck.error }),
    };
  }

  if (event.httpMethod === 'DELETE') {
    const sessionCheck = getAdminSessionFromEvent(event);
    if (sessionCheck.ok) {
      await logAdminActivity(databaseUrl, {
        eventType: 'logout',
        status: 'success',
        context,
        details: { sessionId: sessionCheck.session.jti },
      });
    }

    return {
      statusCode: 200,
      headers: {
        ...PRIVATE_JSON_HEADERS,
        'Set-Cookie': buildClearSessionCookieHeader(event),
      },
      body: JSON.stringify({ ok: true }),
    };
  }

  if (event.httpMethod === 'POST') {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'DATABASE_URL is not configured on the server.' }),
      };
    }

    try {
      const rateCheck = await checkLoginRateLimit(databaseUrl, context.ipAddress);
      if (!rateCheck.allowed) {
        await logAdminActivity(databaseUrl, {
          eventType: 'login_blocked',
          status: 'blocked',
          context,
          details: {
            reason: 'rate_limited',
            retryAfterSeconds: rateCheck.retryAfterSeconds,
            lockedUntil: rateCheck.lockedUntil,
          },
        });
        return {
          statusCode: 429,
          headers: {
            ...PRIVATE_JSON_HEADERS,
            'Retry-After': String(rateCheck.retryAfterSeconds),
          },
          body: JSON.stringify({
            error: `Too many failed attempts. Try again in ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minute(s).`,
            retryAfterSeconds: rateCheck.retryAfterSeconds,
            lockedUntil: rateCheck.lockedUntil,
          }),
        };
      }

      let body;
      try {
        body = JSON.parse(event.body || '{}');
      } catch {
        return {
          statusCode: 400,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({ error: 'Invalid JSON request body.' }),
        };
      }

      const credCheck = verifyAdminCredentials(body.password, body.totpCode);
      if (!credCheck.ok) {
        if (credCheck.status === 503) {
          return {
            statusCode: 503,
            headers: PRIVATE_JSON_HEADERS,
            body: JSON.stringify({ error: credCheck.error }),
          };
        }

        const rateInfo = await recordFailedLogin(databaseUrl, context.ipAddress);
        await logAdminActivity(databaseUrl, {
          eventType: 'login_failed',
          status: 'failure',
          context,
          details: {
            reason: credCheck.reason,
            failedCount: rateInfo.failedCount,
            remainingAttempts: rateInfo.remainingAttempts,
            ...(rateInfo.lockedUntil ? { lockedUntil: rateInfo.lockedUntil } : {}),
          },
        });

        const status = rateInfo.lockedUntil ? 429 : credCheck.status;
        const msg = rateInfo.lockedUntil
          ? 'Too many failed attempts. Admin login locked for 15 minutes.'
          : `${credCheck.error} (${rateInfo.remainingAttempts} attempt${rateInfo.remainingAttempts === 1 ? '' : 's'} remaining)`;

        return {
          statusCode: status,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({
            error: msg,
            remainingAttempts: rateInfo.remainingAttempts,
            lockedUntil: rateInfo.lockedUntil,
          }),
        };
      }

      const replayed = await isTotpStepReplayed(databaseUrl, credCheck.matchedStep);
      if (replayed) {
        await logAdminActivity(databaseUrl, {
          eventType: 'login_failed',
          status: 'blocked',
          context,
          details: { reason: 'totp_replay' },
        });
        return {
          statusCode: 401,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({
            error: 'This authenticator code was already used. Wait for the next 30-second code.',
          }),
        };
      }

      await clearLoginRateLimit(databaseUrl, context.ipAddress, credCheck.matchedStep);
      const { token, session } = createSessionToken();
      const expiresAt = new Date(session.exp * 1000).toISOString();

      await logAdminActivity(databaseUrl, {
        eventType: 'login_success',
        status: 'success',
        context,
        details: {
          sessionId: session.jti,
          expiresAt,
          mfa: 'totp',
        },
      });

      return {
        statusCode: 200,
        headers: {
          ...PRIVATE_JSON_HEADERS,
          'Set-Cookie': buildSessionCookieHeader(token, event),
        },
        body: JSON.stringify({
          ok: true,
          session: {
            jti: session.jti,
            expiresAt,
          },
        }),
      };
    } catch (err) {
      console.error('Admin login error:', err);
      return {
        statusCode: 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({
          error: err.message?.includes('URL') || err.message?.includes('connection')
            ? `Database connection error: ${err.message}`
            : 'Authentication service failed due to a database error.',
        }),
      };
    }
  }

  return {
    statusCode: 405,
    headers: PRIVATE_JSON_HEADERS,
    body: JSON.stringify({ error: 'Method not allowed' }),
  };
}
