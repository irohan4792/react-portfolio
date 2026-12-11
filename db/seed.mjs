import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from '@neondatabase/serverless';
import { defaultPortfolio } from '../src/data/defaultPortfolio.js';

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

      const { profile, socialLinks, resumeItems, skills, projects, playlistTracks } =
        defaultPortfolio;

      await client.query(
        `INSERT INTO profile (
          id, full_name, headline, hero_image,
          about_title, about_heading, about_image, about_paragraphs,
          projects_heading, projects_subtitle, youtube_heading, youtube_subtitle,
          spotify_heading, spotify_subtitle, spotify_embed_url,
          contact_cta_heading, contact_cta_subtitle, contact_image,
          tech_resume_url, ux_resume_url, footer_text, updated_at
        ) VALUES (
          1, $1, $2, $3,
          $4, $5, $6, $7::jsonb,
          $8, $9, $10, $11,
          $12, $13, $14,
          $15, $16, $17,
          $18, $19, $20, NOW()
        )
        ON CONFLICT (id) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          headline = EXCLUDED.headline,
          hero_image = EXCLUDED.hero_image,
          about_title = EXCLUDED.about_title,
          about_heading = EXCLUDED.about_heading,
          about_image = EXCLUDED.about_image,
          about_paragraphs = EXCLUDED.about_paragraphs,
          projects_heading = EXCLUDED.projects_heading,
          projects_subtitle = EXCLUDED.projects_subtitle,
          youtube_heading = EXCLUDED.youtube_heading,
          youtube_subtitle = EXCLUDED.youtube_subtitle,
          spotify_heading = EXCLUDED.spotify_heading,
          spotify_subtitle = EXCLUDED.spotify_subtitle,
          spotify_embed_url = EXCLUDED.spotify_embed_url,
          contact_cta_heading = EXCLUDED.contact_cta_heading,
          contact_cta_subtitle = EXCLUDED.contact_cta_subtitle,
          contact_image = EXCLUDED.contact_image,
          tech_resume_url = EXCLUDED.tech_resume_url,
          ux_resume_url = EXCLUDED.ux_resume_url,
          footer_text = EXCLUDED.footer_text,
          updated_at = NOW()`,
        [
          profile.fullName,
          profile.headline,
          profile.heroImage,
          profile.aboutTitle,
          profile.aboutHeading,
          profile.aboutImage,
          JSON.stringify(profile.aboutParagraphs),
          profile.projectsHeading,
          profile.projectsSubtitle,
          profile.youtubeHeading,
          profile.youtubeSubtitle,
          profile.spotifyHeading,
          profile.spotifySubtitle,
          profile.spotifyEmbedUrl,
          profile.contactCtaHeading,
          profile.contactCtaSubtitle,
          profile.contactImage,
          profile.techResumeUrl,
          profile.uxResumeUrl,
          profile.footerText,
        ]
      );

      // Reset list tables so re-running seed stays clean and idempotent
      await client.query(
        'TRUNCATE TABLE social_links, resume_items, skills, projects, playlist_tracks RESTART IDENTITY'
      );

      for (const link of socialLinks) {
        await client.query(
          'INSERT INTO social_links (platform, url, icon_class, sort_order) VALUES ($1, $2, $3, $4)',
          [link.platform, link.url, link.iconClass, link.sortOrder]
        );
      }

      const allResume = [...resumeItems.education, ...resumeItems.experience];
      for (const item of allResume) {
        await client.query(
          'INSERT INTO resume_items (category, title, organization_period, icon_class, inverted, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
          [
            item.category,
            item.title,
            item.organizationPeriod,
            item.iconClass,
            item.inverted,
            item.sortOrder,
          ]
        );
      }

      const allSkills = [...skills.pie, ...skills.bar];
      for (const skill of allSkills) {
        await client.query(
          'INSERT INTO skills (name, percent, display_type, bar_class, column_group, sort_order) VALUES ($1, $2, $3, $4, $5, $6)',
          [
            skill.name,
            skill.percent,
            skill.displayType,
            skill.barClass,
            skill.columnGroup,
            skill.sortOrder,
          ]
        );
      }

      const allProjects = [...projects.featured, ...projects.youtube];
      for (const proj of allProjects) {
        await client.query(
          'INSERT INTO projects (category, title, date_label, description, image_url, link_url, cta_label, sort_order) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
          [
            proj.category,
            proj.title,
            proj.dateLabel,
            proj.description,
            proj.imageUrl,
            proj.linkUrl,
            proj.ctaLabel,
            proj.sortOrder,
          ]
        );
      }

      for (const track of playlistTracks) {
        await client.query(
          'INSERT INTO playlist_tracks (title, artist, audio_url, sort_order) VALUES ($1, $2, $3, $4)',
          [track.title, track.artist, track.src, track.sortOrder]
        );
      }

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
