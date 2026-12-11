import { fetchPortfolioFromDb } from './_lib/portfolioService.mjs';

const JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-cache',
};

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: JSON_HEADERS, body: '' };
  }

  if (event.httpMethod !== 'GET') {
    return {
      statusCode: 405,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  }

  const databaseUrl = process.env.DATABASE_URL;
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
