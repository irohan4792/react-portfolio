import { Buffer } from 'node:buffer';
import { getAdminSessionFromEvent, getHeader } from './_lib/authService.mjs';
import { extractRequestContext, logAdminActivity } from './_lib/activityService.mjs';
import {
  deleteMediaAssetByKey,
  getMediaAssetByKey,
  listMediaAssets,
  MAX_MEDIA_BYTES,
  saveMediaAsset,
} from './_lib/mediaService.mjs';

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const PRIVATE_JSON_HEADERS = {
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store',
};

function extractAssetKey(event) {
  const fromQuery = event.queryStringParameters?.key;
  if (fromQuery) return decodeURIComponent(fromQuery).trim();

  const rawPath = event.path || '';
  const match = rawPath.match(/\/media\/([^/?#]+)/);
  if (match && match[1]) {
    return decodeURIComponent(match[1]).trim();
  }
  return '';
}

function getSafeDisposition(mimeType, filename) {
  const cleanName = String(filename || 'file').replace(/"/g, '');
  const lowerMime = String(mimeType || '').toLowerCase();
  // Force download for active/scriptable document types like HTML or SVG
  const isUnsafeInline = lowerMime.includes('html') || lowerMime.includes('svg') || lowerMime.includes('javascript');
  return `${isUnsafeInline ? 'attachment' : 'inline'}; filename="${cleanName}"`;
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: PUBLIC_CORS_HEADERS, body: '' };
  }

  const databaseUrl = process.env.DATABASE_URL;
  const assetKey = extractAssetKey(event);

  // Public GET /api/media/<assetKey>
  if (event.httpMethod === 'GET' && assetKey) {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'DATABASE_URL is not configured on the server.' }),
      };
    }

    try {
      const asset = await getMediaAssetByKey(databaseUrl, assetKey);
      if (!asset) {
        return {
          statusCode: 404,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({ error: 'Media asset not found.' }),
        };
      }

      return {
        statusCode: 200,
        isBase64Encoded: true,
        headers: {
          ...PUBLIC_CORS_HEADERS,
          'Content-Type': asset.mimeType,
          'Content-Disposition': getSafeDisposition(asset.mimeType, asset.filename),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Data-Source': 'neon-db',
        },
        body: asset.data.toString('base64'),
      };
    } catch (err) {
      console.error('Failed to serve media asset from Neon:', err);
      return {
        statusCode: 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to load media asset.' }),
      };
    }
  }

  // All list / upload / delete operations require verified 2FA admin session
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

  if (event.httpMethod === 'GET') {
    try {
      const assets = await listMediaAssets(databaseUrl);
      return {
        statusCode: 200,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ assets }),
      };
    } catch (err) {
      console.error('Failed to list media assets:', err);
      return {
        statusCode: 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to list media assets.' }),
      };
    }
  }

  if (event.httpMethod === 'POST') {
    try {
      const rawBody = event.body || '';
      const buffer = event.isBase64Encoded
        ? Buffer.from(rawBody, 'base64')
        : Buffer.from(rawBody, 'utf8');

      if (buffer.length === 0) {
        return {
          statusCode: 400,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({ error: 'Uploaded file is empty.' }),
        };
      }

      if (buffer.length > MAX_MEDIA_BYTES) {
        return {
          statusCode: 413,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({
            error: 'File exceeds the 4.5 MB limit for database storage.',
          }),
        };
      }

      const filename =
        event.queryStringParameters?.filename ||
        getHeader(event.headers, 'x-file-name') ||
        'upload';
      const mimeType =
        getHeader(event.headers, 'content-type') || 'application/octet-stream';

      const asset = await saveMediaAsset(databaseUrl, {
        assetKey: assetKey || undefined,
        filename: decodeURIComponent(filename),
        mimeType,
        data: buffer,
      });

      await logAdminActivity(databaseUrl, {
        eventType: 'media_uploaded',
        status: 'success',
        context,
        details: {
          sessionId: sessionCheck.session.jti,
          assetKey: asset.assetKey,
          filename: asset.filename,
          mimeType: asset.mimeType,
          sizeBytes: asset.sizeBytes,
        },
      });

      return {
        statusCode: 201,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ ok: true, asset }),
      };
    } catch (err) {
      console.error('Failed to upload media asset:', err);
      await logAdminActivity(databaseUrl, {
        eventType: 'media_uploaded',
        status: 'failure',
        context,
        details: {
          sessionId: sessionCheck.session.jti,
          error: err.message,
        },
      });
      return {
        statusCode: 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: err.message || 'Failed to upload file.' }),
      };
    }
  }

  if (event.httpMethod === 'DELETE') {
    if (!assetKey) {
      return {
        statusCode: 400,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'Missing asset key to delete.' }),
      };
    }

    try {
      const deleted = await deleteMediaAssetByKey(databaseUrl, assetKey);
      if (!deleted) {
        return {
          statusCode: 404,
          headers: PRIVATE_JSON_HEADERS,
          body: JSON.stringify({ error: 'Media asset not found.' }),
        };
      }

      await logAdminActivity(databaseUrl, {
        eventType: 'media_deleted',
        status: 'success',
        context,
        details: {
          sessionId: sessionCheck.session.jti,
          assetKey,
        },
      });

      return {
        statusCode: 200,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ ok: true }),
      };
    } catch (err) {
      console.error('Failed to delete media asset:', err);
      return {
        statusCode: 500,
        headers: PRIVATE_JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to delete media asset.' }),
      };
    }
  }

  return {
    statusCode: 405,
    headers: PRIVATE_JSON_HEADERS,
    body: JSON.stringify({ error: 'Method not allowed' }),
  };
}
