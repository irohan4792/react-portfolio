-- Neon PostgreSQL Schema for Portfolio

CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  full_name TEXT NOT NULL,
  headline TEXT NOT NULL,
  hero_image TEXT NOT NULL,
  about_title TEXT NOT NULL,
  about_heading TEXT NOT NULL,
  about_image TEXT NOT NULL,
  about_paragraphs JSONB NOT NULL DEFAULT '[]'::jsonb,
  projects_heading TEXT NOT NULL,
  projects_subtitle TEXT NOT NULL,
  youtube_heading TEXT NOT NULL,
  youtube_subtitle TEXT NOT NULL,
  spotify_heading TEXT NOT NULL,
  spotify_subtitle TEXT NOT NULL,
  spotify_embed_url TEXT NOT NULL,
  contact_cta_heading TEXT NOT NULL,
  contact_cta_subtitle TEXT NOT NULL,
  contact_image TEXT NOT NULL,
  tech_resume_url TEXT NOT NULL,
  ux_resume_url TEXT NOT NULL,
  footer_text TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS social_links (
  id SERIAL PRIMARY KEY,
  platform TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  icon_class TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS resume_items (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('education', 'experience')),
  title TEXT NOT NULL,
  organization_period TEXT NOT NULL,
  icon_class TEXT NOT NULL,
  inverted BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS skills (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  percent INTEGER NOT NULL CHECK (percent >= 0 AND percent <= 100),
  display_type TEXT NOT NULL CHECK (display_type IN ('pie', 'bar')),
  bar_class TEXT,
  column_group INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS projects (
  id SERIAL PRIMARY KEY,
  category TEXT NOT NULL CHECK (category IN ('project', 'youtube')),
  title TEXT NOT NULL,
  date_label TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT NOT NULL,
  link_url TEXT NOT NULL,
  cta_label TEXT NOT NULL DEFAULT 'Visit',
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS playlist_tracks (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  audio_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS media_assets (
  id SERIAL PRIMARY KEY,
  asset_key TEXT NOT NULL UNIQUE,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_links_sort ON social_links (sort_order, id);
CREATE INDEX IF NOT EXISTS idx_resume_items_cat_sort ON resume_items (category, sort_order, id);
CREATE INDEX IF NOT EXISTS idx_skills_type_sort ON skills (display_type, sort_order, id);
CREATE INDEX IF NOT EXISTS idx_projects_cat_sort ON projects (category, sort_order, id);
CREATE INDEX IF NOT EXISTS idx_playlist_tracks_sort ON playlist_tracks (sort_order, id);
CREATE INDEX IF NOT EXISTS idx_media_assets_created ON media_assets (created_at DESC, id DESC);
