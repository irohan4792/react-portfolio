import { getAdminSessionFromEvent } from './_lib/authService.mjs';
import {
  extractRequestContext,
  fetchAdminActivityLogs,
  logAdminActivity,
} from './_lib/activityService.mjs';

const PRIVATE_JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const databaseUrl = process.env.DATABASE_URL;
  const context = extractRequestContext(event);

  const sessionCheck = getAdminSessionFromEvent(event);
  if (!sessionCheck.ok) {
    if (sessionCheck.status !== 503) {
      await logAdminActivity(databaseUrl, {
        eventType: 'unauthorized_access',
        status: 'blocked',
        context,
        details: { reason: sessionCheck.reason },
      });
    }
    return {
      statusCode: sessionCheck.status,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({ error: sessionCheck.error }),
    };
  }

  if (!databaseUrl) {
    return {
      statusCode: 503,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({ error: 'DATABASE_URL is not configured on the server.' }),
    };
  }

  try {
    const category = event.queryStringParameters?.category || 'all';
    const limit = event.queryStringParameters?.limit || 100;
    const data = await fetchAdminActivityLogs(databaseUrl, { category, limit });
    return {
      statusCode: 200,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify(data),
    };
  } catch (err) {
    console.error('Failed to fetch admin activity logs:', err);
    return {
      statusCode: 500,
      headers: PRIVATE_JSON_HEADERS,
      body: JSON.stringify({ error: 'Failed to load activity logs.' }),
    };
  }
}
