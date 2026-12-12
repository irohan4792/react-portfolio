import { Buffer } from 'node:buffer';
import { verifyAdminPassword } from './_lib/portfolioService.mjs';
import {
  deleteMediaAssetByKey,
  getMediaAssetByKey,
  listMediaAssets,
  MAX_MEDIA_BYTES,
  saveMediaAsset,
} from './_lib/mediaService.mjs';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-File-Name',
};

const JSON_HEADERS = {
  ...CORS_HEADERS,
  'Content-Type': 'application/json',
  'Cache-Control': 'no-cache',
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

function getHeader(headers, name) {
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v || '';
  }
  return '';
}

export async function handler(event) {
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  const databaseUrl = process.env.DATABASE_URL;
  const assetKey = extractAssetKey(event);

  // Public GET /api/media/<assetKey>
  if (event.httpMethod === 'GET' && assetKey) {
    if (!databaseUrl) {
      return {
        statusCode: 503,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'DATABASE_URL is not configured on the server.' }),
      };
    }

    try {
      const asset = await getMediaAssetByKey(databaseUrl, assetKey);
      if (!asset) {
        return {
          statusCode: 404,
          headers: JSON_HEADERS,
          body: JSON.stringify({ error: 'Media asset not found.' }),
        };
      }

      return {
        statusCode: 200,
        isBase64Encoded: true,
        headers: {
          ...CORS_HEADERS,
          'Content-Type': asset.mimeType,
          'Content-Disposition': `inline; filename="${asset.filename.replace(/"/g, '')}"`,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Data-Source': 'neon-db',
        },
        body: asset.data.toString('base64'),
      };
    } catch (err) {
      console.error('Failed to serve media asset from Neon:', err);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to load media asset.' }),
      };
    }
  }

  // All list / upload / delete operations require ADMIN_PASSWORD
  const authHeader = getHeader(event.headers, 'authorization');
  const authCheck = verifyAdminPassword(authHeader, process.env.ADMIN_PASSWORD);
  if (!authCheck.ok) {
    return {
      statusCode: authCheck.status,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: authCheck.error }),
    };
  }

  if (!databaseUrl) {
    return {
      statusCode: 503,
      headers: JSON_HEADERS,
      body: JSON.stringify({ error: 'DATABASE_URL is not configured on the server.' }),
    };
  }

  if (event.httpMethod === 'GET') {
    try {
      const assets = await listMediaAssets(databaseUrl);
      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({ assets }),
      };
    } catch (err) {
      console.error('Failed to list media assets:', err);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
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
          headers: JSON_HEADERS,
          body: JSON.stringify({ error: 'Uploaded file is empty.' }),
        };
      }

      if (buffer.length > MAX_MEDIA_BYTES) {
        return {
          statusCode: 413,
          headers: JSON_HEADERS,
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

      return {
        statusCode: 201,
        headers: JSON_HEADERS,
        body: JSON.stringify({ ok: true, asset }),
      };
    } catch (err) {
      console.error('Failed to upload media asset:', err);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: err.message || 'Failed to upload file.' }),
      };
    }
  }

  if (event.httpMethod === 'DELETE') {
    if (!assetKey) {
      return {
        statusCode: 400,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Missing asset key to delete.' }),
      };
    }

    try {
      const deleted = await deleteMediaAssetByKey(databaseUrl, assetKey);
      if (!deleted) {
        return {
          statusCode: 404,
          headers: JSON_HEADERS,
          body: JSON.stringify({ error: 'Media asset not found.' }),
        };
      }
      return {
        statusCode: 200,
        headers: JSON_HEADERS,
        body: JSON.stringify({ ok: true }),
      };
    } catch (err) {
      console.error('Failed to delete media asset:', err);
      return {
        statusCode: 500,
        headers: JSON_HEADERS,
        body: JSON.stringify({ error: 'Failed to delete media asset.' }),
      };
    }
  }

  return {
    statusCode: 405,
    headers: JSON_HEADERS,
    body: JSON.stringify({ error: 'Method not allowed' }),
  };
}
