import crypto from 'node:crypto';
import { neon, Pool } from '@neondatabase/serverless';

/**
 * Constant-time admin password verification using SHA-256 digests.
 */
export function verifyAdminPassword(authHeader, expectedPassword) {
  if (!expectedPassword) {
    return { ok: false, status: 503, error: 'ADMIN_PASSWORD is not configured on the server.' };
  }

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Missing admin authorization token.' };
  }

  const provided = authHeader.slice('Bearer '.length).trim();
  if (!provided) {
    return { ok: false, status: 401, error: 'Invalid admin password.' };
  }

  const providedHash = crypto.createHash('sha256').update(provided).digest();
  const expectedHash = crypto.createHash('sha256').update(expectedPassword).digest();

  if (!crypto.timingSafeEqual(providedHash, expectedHash)) {
    return { ok: false, status: 401, error: 'Invalid admin password.' };
  }

  return { ok: true };
}

/**
 * Fetches all portfolio sections from Neon PostgreSQL and formats them
 * to match the frontend PortfolioContext schema.
 */
export async function fetchPortfolioFromDb(databaseUrl) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const sql = neon(databaseUrl);

  const [
    profileRows,
    socialRows,
    resumeRows,
    skillRows,
    projectRows,
    trackRows,
  ] = await Promise.all([
    sql`SELECT * FROM profile WHERE id = 1 LIMIT 1`,
    sql`SELECT id, platform, url, icon_class, sort_order FROM social_links ORDER BY sort_order ASC, id ASC`,
    sql`SELECT id, category, title, organization_period, icon_class, inverted, sort_order FROM resume_items ORDER BY sort_order ASC, id ASC`,
    sql`SELECT id, name, percent, display_type, bar_class, column_group, sort_order FROM skills ORDER BY sort_order ASC, id ASC`,
    sql`SELECT id, category, title, date_label, description, image_url, link_url, cta_label, sort_order FROM projects ORDER BY sort_order ASC, id ASC`,
    sql`SELECT id, title, artist, audio_url, sort_order FROM playlist_tracks ORDER BY sort_order ASC, id ASC`,
  ]);

  const p = profileRows[0];
  if (!p) {
    throw new Error('Profile record not found in database. Run npm run db:seed.');
  }

  const aboutParagraphs = Array.isArray(p.about_paragraphs)
    ? p.about_paragraphs
    : typeof p.about_paragraphs === 'string'
      ? JSON.parse(p.about_paragraphs)
      : [];

  return {
    profile: {
      fullName: p.full_name,
      headline: p.headline,
      heroImage: p.hero_image,
      aboutTitle: p.about_title,
      aboutHeading: p.about_heading,
      aboutImage: p.about_image,
      aboutParagraphs,
      projectsHeading: p.projects_heading,
      projectsSubtitle: p.projects_subtitle,
      youtubeHeading: p.youtube_heading,
      youtubeSubtitle: p.youtube_subtitle,
      spotifyHeading: p.spotify_heading,
      spotifySubtitle: p.spotify_subtitle,
      spotifyEmbedUrl: p.spotify_embed_url,
      contactCtaHeading: p.contact_cta_heading,
      contactCtaSubtitle: p.contact_cta_subtitle,
      contactImage: p.contact_image,
      techResumeUrl: p.tech_resume_url,
      uxResumeUrl: p.ux_resume_url,
      footerText: p.footer_text,
    },
    socialLinks: socialRows.map((row) => ({
      id: row.id,
      platform: row.platform,
      url: row.url,
      iconClass: row.icon_class,
      sortOrder: row.sort_order,
    })),
    resumeItems: {
      education: resumeRows
        .filter((row) => row.category === 'education')
        .map(mapResumeRow),
      experience: resumeRows
        .filter((row) => row.category === 'experience')
        .map(mapResumeRow),
    },
    skills: {
      pie: skillRows
        .filter((row) => row.display_type === 'pie')
        .map(mapSkillRow),
      bar: skillRows
        .filter((row) => row.display_type === 'bar')
        .map(mapSkillRow),
    },
    projects: {
      featured: projectRows
        .filter((row) => row.category === 'project')
        .map(mapProjectRow),
      youtube: projectRows
        .filter((row) => row.category === 'youtube')
        .map(mapProjectRow),
    },
    playlistTracks: trackRows.map((row) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      src: row.audio_url,
      sortOrder: row.sort_order,
    })),
  };
}

/**
 * Validates and normalizes an incoming portfolio payload before writing to Neon.
 */
export function validatePortfolioPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Request body must be a JSON object.');
  }

  const p = payload.profile;
  if (!p || typeof p !== 'object' || !String(p.fullName || '').trim()) {
    throw new Error('Profile fullName is required.');
  }

  const clampPercent = (val) => {
    const num = Number(val);
    if (Number.isNaN(num)) return 0;
    return Math.max(0, Math.min(100, Math.round(num)));
  };

  const str = (val, fallback = '') =>
    val === undefined || val === null ? fallback : String(val);

  const normalized = {
    profile: {
      fullName: str(p.fullName).trim(),
      headline: str(p.headline).trim(),
      heroImage: str(p.heroImage, '/images/cover_bg_4.jpg').trim(),
      aboutTitle: str(p.aboutTitle, 'About Me').trim(),
      aboutHeading: str(p.aboutHeading, 'Hello There!').trim(),
      aboutImage: str(p.aboutImage, '/images/cover_bg_5.jpeg').trim(),
      aboutParagraphs: Array.isArray(p.aboutParagraphs)
        ? p.aboutParagraphs.map((item) => str(item)).filter((item) => item.trim().length > 0)
        : [],
      projectsHeading: str(p.projectsHeading, 'Projects').trim(),
      projectsSubtitle: str(p.projectsSubtitle).trim(),
      youtubeHeading: str(p.youtubeHeading, 'Posts on Youtube').trim(),
      youtubeSubtitle: str(p.youtubeSubtitle).trim(),
      spotifyHeading: str(p.spotifyHeading, 'Vibing To 🎧').trim(),
      spotifySubtitle: str(p.spotifySubtitle).trim(),
      spotifyEmbedUrl: str(p.spotifyEmbedUrl).trim(),
      contactCtaHeading: str(p.contactCtaHeading, 'Get in touch!!').trim(),
      contactCtaSubtitle: str(p.contactCtaSubtitle).trim(),
      contactImage: str(p.contactImage, '/images/cover_bg_6.jpeg').trim(),
      techResumeUrl: str(p.techResumeUrl, 'resume.pdf').trim(),
      uxResumeUrl: str(p.uxResumeUrl, 'resume ux.pdf').trim(),
      footerText: str(p.footerText).trim(),
    },
    socialLinks: (Array.isArray(payload.socialLinks) ? payload.socialLinks : [])
      .filter((item) => item && str(item.platform).trim() && str(item.url).trim())
      .map((item, idx) => ({
        platform: str(item.platform).trim().toLowerCase(),
        url: str(item.url).trim(),
        iconClass: str(item.iconClass, 'icon-link').trim(),
        sortOrder: idx + 1,
      })),
    resumeItems: {
      education: (Array.isArray(payload.resumeItems?.education) ? payload.resumeItems.education : [])
        .filter((item) => item && str(item.title).trim())
        .map((item, idx) => ({
          category: 'education',
          title: str(item.title).trim(),
          organizationPeriod: str(item.organizationPeriod).trim(),
          iconClass: str(item.iconClass, 'icon-graduation-cap').trim(),
          inverted: Boolean(item.inverted),
          sortOrder: idx + 1,
        })),
      experience: (Array.isArray(payload.resumeItems?.experience) ? payload.resumeItems.experience : [])
        .filter((item) => item && str(item.title).trim())
        .map((item, idx) => ({
          category: 'experience',
          title: str(item.title).trim(),
          organizationPeriod: str(item.organizationPeriod).trim(),
          iconClass: str(item.iconClass, 'icon-suitcase').trim(),
          inverted: Boolean(item.inverted),
          sortOrder: idx + 1,
        })),
    },
    skills: {
      pie: (Array.isArray(payload.skills?.pie) ? payload.skills.pie : [])
        .filter((item) => item && str(item.name).trim())
        .map((item, idx) => ({
          name: str(item.name).trim(),
          percent: clampPercent(item.percent),
          displayType: 'pie',
          barClass: null,
          columnGroup: 1,
          sortOrder: idx + 1,
        })),
      bar: (Array.isArray(payload.skills?.bar) ? payload.skills.bar : [])
        .filter((item) => item && str(item.name).trim())
        .map((item, idx) => ({
          name: str(item.name).trim(),
          percent: clampPercent(item.percent),
          displayType: 'bar',
          barClass: str(item.barClass, 'progress-bar-1').trim(),
          columnGroup: Number(item.columnGroup) === 2 ? 2 : 1,
          sortOrder: idx + 1,
        })),
    },
    projects: {
      featured: (Array.isArray(payload.projects?.featured) ? payload.projects.featured : [])
        .filter((item) => item && str(item.title).trim())
        .map((item, idx) => ({
          category: 'project',
          title: str(item.title).trim(),
          dateLabel: str(item.dateLabel).trim(),
          description: str(item.description).trim(),
          imageUrl: str(item.imageUrl, '/images/portfolio-1.png').trim(),
          linkUrl: str(item.linkUrl, '#').trim(),
          ctaLabel: str(item.ctaLabel, 'Visit').trim() || 'Visit',
          sortOrder: idx + 1,
        })),
      youtube: (Array.isArray(payload.projects?.youtube) ? payload.projects.youtube : [])
        .filter((item) => item && str(item.title).trim())
        .map((item, idx) => ({
          category: 'youtube',
          title: str(item.title).trim(),
          dateLabel: str(item.dateLabel).trim(),
          description: str(item.description).trim(),
          imageUrl: str(item.imageUrl, '/images/portfolio-1.png').trim(),
          linkUrl: str(item.linkUrl, '#').trim(),
          ctaLabel: str(item.ctaLabel, 'Visit').trim() || 'Visit',
          sortOrder: idx + 1,
        })),
    },
    playlistTracks: (Array.isArray(payload.playlistTracks) ? payload.playlistTracks : [])
      .filter((item) => item && str(item.title).trim() && str(item.src).trim())
      .map((item, idx) => ({
        title: str(item.title).trim(),
        artist: str(item.artist, p.fullName || 'Rohan Sharma').trim(),
        src: str(item.src).trim(),
        sortOrder: idx + 1,
      })),
  };

  return normalized;
}

/**
 * Writes the full portfolio payload into an already-connected pg/Neon Pool client.
 */
export async function writePortfolioWithClient(client, portfolioData) {
  const { profile, socialLinks, resumeItems, skills, projects, playlistTracks } =
    validatePortfolioPayload(portfolioData);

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
}

/**
 * Validates and persists the full portfolio payload into Neon inside a transaction,
 * then returns the fresh database state.
 */
export async function savePortfolioToDb(databaseUrl, payload) {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is not configured.');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await writePortfolioWithClient(client, payload);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }

  return fetchPortfolioFromDb(databaseUrl);
}

function mapResumeRow(row) {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    organizationPeriod: row.organization_period,
    iconClass: row.icon_class,
    inverted: Boolean(row.inverted),
    sortOrder: row.sort_order,
  };
}

function mapSkillRow(row) {
  return {
    id: row.id,
    name: row.name,
    percent: Number(row.percent),
    displayType: row.display_type,
    barClass: row.bar_class,
    columnGroup: Number(row.column_group),
    sortOrder: row.sort_order,
  };
}

function mapProjectRow(row) {
  return {
    id: row.id,
    category: row.category,
    title: row.title,
    dateLabel: row.date_label,
    description: row.description,
    imageUrl: row.image_url,
    linkUrl: row.link_url,
    ctaLabel: row.cta_label,
    sortOrder: row.sort_order,
  };
}
