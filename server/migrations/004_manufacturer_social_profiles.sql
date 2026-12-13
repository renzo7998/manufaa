-- Optional public Instagram and TikTok profile URLs for manufacturers.
ALTER TABLE manufacturer_profiles ADD COLUMN IF NOT EXISTS instagram TEXT;
ALTER TABLE manufacturer_profiles ADD COLUMN IF NOT EXISTS tiktok TEXT;
