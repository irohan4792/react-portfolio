import {
  fetchPortfolioFromDb,
  savePortfolioToDb,
  verifyAdminPassword,
} from './_lib/portfolioService.mjs';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Cache-Control': 'no-cache',
};

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (event.httpMethod === 'GET') {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          error: 'DATABASE_URL is not configured on the server.',
        }),
      };
    }

    try {
      const data = await fetchPortfolioFromDb(databaseUrl);
      return {
        statusCode: 200,
        headers: {
          ...JSON_HEADERS,
          'X-Data-Source': 'neon-db',
        },
        body: JSON.stringify(data),
      };
    } catch (err) {
      console.error('Failed to load portfolio from Neon:', err);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          error: 'Failed to load portfolio data from database.',
        }),
      };
    }
  }

  // Write/admin operations require ADMIN_PASSWORD verification
  const authHeader =
    event.headers?.authorization || event.headers?.Authorization || '';
  const authCheck = verifyAdminPassword(authHeader, process.env.ADMIN_PASSWORD);
  if (!authCheck.ok) {
    return {
      statusCode: authCheck.status,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: authCheck.error }),
    };
  }

  if (event.httpMethod === 'POST') {
    return {
      statusCode: 200,
      headers: JSON_HEADERS,
      body: JSON.stringify({ ok: true }),
    };
  }

  if (event.httpMethod === 'PUT') {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          error: 'DATABASE_URL is not configured on the server.',
        }),
      };
    }

    let payload;
    try {
      payload = JSON.parse(event.body || '{}');
    } catch {
      return {
        statusCode: 400,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Invalid JSON request body.' }),
      };
    }

    try {
      const updated = await savePortfolioToDb(databaseUrl, payload);
      return {
        statusCode: 200,
        headers: {
          ...JSON_HEADERS,
          'X-Data-Source': 'neon-db',
        },
        body: JSON.stringify({ ok: true, data: updated }),
      };
    } catch (err) {
      console.error('Failed to save portfolio to Neon:', err);
      const isValidationError =
        err.message?.includes('required') || err.message?.includes('JSON object');
      return {
        statusCode: isValidationError ? 400 : 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({
          error: err.message || 'Failed to save portfolio data to database.',
        }),
      };
    }
  }

  return {
    statusCode: 405,
    headers: JSON_HEADERS,
    body: JSON.stringify({ error: 'Method not allowed' }),
  };
}
