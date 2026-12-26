import {
  fetchPortfolioFromDb,
  savePortfolioToDb,
} from './_lib/portfolioService.mjs';
import { getAdminSessionFromEvent } from './_lib/authService.mjs';
import { extractRequestContext, logAdminActivity } from './_lib/activityService.mjs';

const PUBLIC_JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-cache',
};

const PRIVATE_JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: PUBLIC_JSON_HEADERS, body: '' };
  }

  const databaseUrl = process.env.DATABASE_URL;

  if (event.httpMethod === 'GET') {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: PUBLIC_JSON_HEADERS,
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
          ...PUBLIC_JSON_HEADERS,
          'X-Data-Source': 'neon-db',
        },
        body: JSON.stringify(data),
      };
    } catch (err) {
      console.error('Failed to load portfolio from Neon:', err);
      return {
        statusCode: 500,
        headers: PUBLIC_JSON_HEADERS,
        body: JSON.stringify({
          error: 'Failed to load portfolio data from database.',
        }),
      };
    }
  }

  if (event.httpMethod === 'PUT') {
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
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'Invalid JSON request body.' }),
      };
    }

    try {
      const updated = await savePortfolioToDb(databaseUrl, payload);
      await logAdminActivity(databaseUrl, {
        eventType: 'portfolio_updated',
        status: 'success',
        context,
        details: {
          sessionId: sessionCheck.session.jti,
          fullName: updated.profile.fullName,
          counts: {
            socialLinks: updated.socialLinks.length,
            education: updated.resumeItems.education.length,
            experience: updated.resumeItems.experience.length,
            pieSkills: updated.skills.pie.length,
            barSkills: updated.skills.bar.length,
            featuredProjects: updated.projects.featured.length,
            youtubePosts: updated.projects.youtube.length,
            playlistTracks: updated.playlistTracks.length,
          },
        },
      });

      return {
        statusCode: 200,
        headers: {
          ...PRIVATE_JSON_HEADERS,
          'X-Data-Source': 'neon-db',
        },
        body: JSON.stringify({ ok: true, data: updated }),
      };
    } catch (err) {
      console.error('Failed to save portfolio to Neon:', err);
      const isValidationError =
        err.message?.includes('required') || err.message?.includes('JSON object');
      await logAdminActivity(databaseUrl, {
        eventType: 'portfolio_updated',
        status: 'failure',
        context,
        details: {
          sessionId: sessionCheck.session.jti,
          error: err.message,
        },
      });
      return {
        statusCode: isValidationError ? 400 : 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({
          error: err.message || 'Failed to save portfolio data to database.',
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
