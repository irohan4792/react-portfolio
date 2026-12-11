import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from '@neondatabase/serverless';
import { defaultPortfolio } from '../src/data/defaultPortfolio.js';
import { writePortfolioWithClient } from '../netlify/functions/_lib/portfolioService.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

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
      await writePortfolioWithClient(client, defaultPortfolio);
      await client.query('COMMIT');
      console.log('Neon database seeded successfully!');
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
