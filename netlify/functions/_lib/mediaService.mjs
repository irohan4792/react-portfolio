import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import { createNeonSql } from './neonClient.mjs';

export const MAX_MEDIA_BYTES = Math.floor(4.5 * 1024 * 1024); // 4.5 MB (safe under Netlify 6 MB limit)

export function toBuffer(val) {
  if (Buffer.isBuffer(val)) return val;
  if (val instanceof Uint8Array) {
    return Buffer.from(val.buffer, val.byteOffset, val.byteLength);
  }
  if (val instanceof ArrayBuffer) return Buffer.from(val);
  if (typeof val === 'string' && val.startsWith('\\x')) {
    return Buffer.from(val.slice(2), 'hex');
  }
  return Buffer.from(val);
}

export function sanitizeFilename(name) {
  const base = String(name || 'file')
    .replace(/[/\\]/g, '_')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  return base || 'file';
}

export function createAssetKey(filename) {
  const stem = sanitizeFilename(filename)
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'asset';
  const suffix = crypto.randomBytes(4).toString('hex');
  return `${stem}-${Date.now().toString(36)}-${suffix}`;
}

export async function saveMediaAsset(databaseUrl, { assetKey, filename, mimeType, data }) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const buffer = toBuffer(data);
  if (buffer.length === 0) {
    throw new Error('Uploaded file is empty.');
  }
  if (buffer.length > MAX_MEDIA_BYTES) {
    throw new Error('File exceeds the 4.5 MB serverless upload limit.');
  }

  const safeName = sanitizeFilename(filename);
  const safeMime = String(mimeType || 'application/octet-stream').split(';')[0].trim();
  const key = assetKey || createAssetKey(safeName);

  const sql = createNeonSql(databaseUrl);
  const rows = await sql`
    INSERT INTO media_assets (asset_key, filename, mime_type, size_bytes, data, created_at)
    VALUES (${key}, ${safeName}, ${safeMime}, ${buffer.length}, ${buffer}, NOW())
    ON CONFLICT (asset_key) DO UPDATE SET
      filename = EXCLUDED.filename,
      mime_type = EXCLUDED.mime_type,
      size_bytes = EXCLUDED.size_bytes,
      data = EXCLUDED.data,
      created_at = NOW()
    RETURNING id, asset_key, filename, mime_type, size_bytes, created_at
  `;

  const row = rows[0];
  return {
    id: row.id,
    assetKey: row.asset_key,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    createdAt: row.created_at,
    url: `/api/media/${row.asset_key}`,
  };
}

export async function getMediaAssetByKey(databaseUrl, assetKey) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const sql = createNeonSql(databaseUrl);
  const rows = await sql`
    SELECT id, asset_key, filename, mime_type, size_bytes, data, created_at
    FROM media_assets
    WHERE asset_key = ${assetKey}
    LIMIT 1
  `;

  const row = rows[0];
  if (!row) return null;

  return {
    id: row.id,
    assetKey: row.asset_key,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    data: toBuffer(row.data),
    createdAt: row.created_at,
  };
}

export async function listMediaAssets(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const sql = createNeonSql(databaseUrl);
  const rows = await sql`
    SELECT id, asset_key, filename, mime_type, size_bytes, created_at
    FROM media_assets
    ORDER BY created_at DESC, id DESC
  `;

  return rows.map((row) => ({
    id: row.id,
    assetKey: row.asset_key,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    createdAt: row.created_at,
    url: `/api/media/${row.asset_key}`,
  }));
}

export async function deleteMediaAssetByKey(databaseUrl, assetKey) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const sql = createNeonSql(databaseUrl);
  const rows = await sql`
    DELETE FROM media_assets
    WHERE asset_key = ${assetKey}
    RETURNING asset_key
  `;
  return rows.length > 0;
}
