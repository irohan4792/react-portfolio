import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from '@neondatabase/serverless';
import { defaultPortfolio } from '../src/data/defaultPortfolio.js';
import { writePortfolioWithClient } from '../netlify/functions/_lib/portfolioService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const INITIAL_IMAGE_ASSETS = [
  { localPath: 'public/images/cover_bg_4.jpg', assetKey: 'hero-bg', mimeType: 'image/jpeg' },
  { localPath: 'public/images/cover_bg_5.jpeg', assetKey: 'about-bg', mimeType: 'image/jpeg' },
  { localPath: 'public/images/cover_bg_6.jpeg', assetKey: 'contact-bg', mimeType: 'image/jpeg' },
  { localPath: 'public/images/moovymaster.jpg', assetKey: 'project-moovymaster', mimeType: 'image/jpeg' },
  { localPath: 'public/images/nikestore.png', assetKey: 'project-nikestore', mimeType: 'image/png' },
  { localPath: 'public/images/ai-saas.png', assetKey: 'project-ai-saas', mimeType: 'image/png' },
  { localPath: 'public/images/portfolio-1.png', assetKey: 'youtube-kaise-hua', mimeType: 'image/png' },
  { localPath: 'public/images/portfolio-2.png', assetKey: 'youtube-tum-hi-ho', mimeType: 'image/png' },
  { localPath: 'public/images/portfolio-3.png', assetKey: 'youtube-arcade', mimeType: 'image/png' },
];

function loadEnvIfNeeded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.join(rootDir, '.env');
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const rawVal = trimmed.slice(eqIndex + 1).trim();
    const value = rawVal.replace(/^(['"])(.*)\1$/, '$2');
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

async function seedMediaAssets(client) {
  const urlMap = {};

  for (const asset of INITIAL_IMAGE_ASSETS) {
    const fullPath = path.join(rootDir, asset.localPath);
    if (!fs.existsSync(fullPath)) continue;

    const buffer = fs.readFileSync(fullPath);
    const filename = path.basename(fullPath);

    await client.query(
      `INSERT INTO media_assets (asset_key, filename, mime_type, size_bytes, data, created_at)
       VALUES ($1, $2, $3, $4, $5, NOW())
       ON CONFLICT (asset_key) DO UPDATE SET
         filename = EXCLUDED.filename,
         mime_type = EXCLUDED.mime_type,
         size_bytes = EXCLUDED.size_bytes,
         data = EXCLUDED.data,
         created_at = NOW()`,
      [asset.assetKey, filename, asset.mimeType, buffer.length, buffer]
    );

    const publicRelative = '/' + asset.localPath.replace(/^public\//, '');
    urlMap[publicRelative] = `/api/media/${asset.assetKey}`;
  }

  return urlMap;
}

function applyMediaUrls(portfolio, urlMap) {
  const mapUrl = (val) => urlMap[val] || val;
  return {
    ...portfolio,
    profile: {
      ...portfolio.profile,
      heroImage: mapUrl(portfolio.profile.heroImage),
      aboutImage: mapUrl(portfolio.profile.aboutImage),
      contactImage: mapUrl(portfolio.profile.contactImage),
    },
    projects: {
      featured: portfolio.projects.featured.map((item) => ({
        ...item,
        imageUrl: mapUrl(item.imageUrl),
      })),
      youtube: portfolio.projects.youtube.map((item) => ({
        ...item,
        imageUrl: mapUrl(item.imageUrl),
      })),
    },
  };
}

async function seed() {
  loadEnvIfNeeded();

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error(
      'Missing DATABASE_URL. Set DATABASE_URL in .env or pass it in the environment before running db:seed.'
    );
    process.exit(1);
  }

  const schemaSql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf-8');
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    console.log('Applying schema to Neon PostgreSQL...');
    await pool.query(schemaSql);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const urlMap = await seedMediaAssets(client);
      const seededPortfolio = applyMediaUrls(defaultPortfolio, urlMap);
      await writePortfolioWithClient(client, seededPortfolio);
      await client.query('COMMIT');
      console.log(
        `Neon database seeded successfully! (${Object.keys(urlMap).length} media assets stored in DB)`
      );
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Database seed failed:', err);
  process.exit(1);
});
