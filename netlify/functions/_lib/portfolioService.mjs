import { neon } from '@neondatabase/serverless';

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
