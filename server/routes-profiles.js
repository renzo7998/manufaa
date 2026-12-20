const express = require("express");
const fs = require("fs");
const path = require("path");
const db = require("./db");
const { requireAuth, requireRole } = require("./auth");
const { publicUser, getUser } = require("./users");

const { saveImage, deleteUpload } = require("./uploads");

const manufacturerSocialColumnsReady = Promise.all([
  db.query("ALTER TABLE manufacturer_profiles ADD COLUMN IF NOT EXISTS instagram TEXT"),
  db.query("ALTER TABLE manufacturer_profiles ADD COLUMN IF NOT EXISTS tiktok TEXT"),
]).catch((error) => {
  console.error("Could not ensure manufacturer social profile columns:", error.message);
  throw error;
});

/* ---------- helpers ---------- */

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function wholeNumber(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function socialProfileUrl(value, domain) {
  const raw = text(value, 200);
  if (!raw) return "";

  const username = raw.startsWith("@") ? raw.slice(1) : raw;
  const maxUsernameLength = domain === "instagram.com" ? 30 : 24;
  if (username.length >= 1 && username.length <= maxUsernameLength &&
      /^[A-Za-z0-9._]+$/.test(username) &&
      !username.startsWith(".") && !username.endsWith(".")) {
    const path = domain === "tiktok.com" ? `/@${username}` : `/${username}/`;
    return `https://www.${domain}${path}`;
  }

  let url;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch (error) {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" ||
      (host !== domain && !host.endsWith("." + domain)) ||
      !url.pathname.split("/").filter(Boolean).length) {
    return null;
  }

  return url.toString();
}

function parseCategories(raw) {
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (e) {
    return [];
  }
}

// includeAddress is false for anything other than the owner: the page
// promises the exact address is not shown publicly.
function manufacturerToApi(row, includeAddress, includeSocials = false) {
  const verificationExpiry = row.verification_expires_at ? new Date(String(row.verification_expires_at).replace(" ", "T") + "Z") : null;
  const verificationActive = row.verification_status === "approved" && (!verificationExpiry || verificationExpiry > new Date());
  const profile = {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    years: row.years,
    description: row.description,
    categories: parseCategories(row.categories),
    moq: row.moq,
    price: row.price,
    country: row.country,
    city: row.city,
    location: `${row.city}, ${row.country}`,
    profileImage: row.profile_image || "",
    verified: verificationActive,
    verificationStatus: row.verification_status === "approved" && !verificationActive ? "expired" : row.verification_status || "not_applied",
    premium: !!row.premium_active && verificationActive,
    rating: row.rating,
    responseRate: row.response_rate,
  };
  if (includeAddress) profile.address = row.address || "";
  if (includeAddress || includeSocials) {
    profile.instagram = row.instagram || "";
    profile.tiktok = row.tiktok || "";
  }
  return profile;
}

// Turns the browser's image (new data URL, or the path it already has)
// into the path we store. Returns null when the picture was removed.
async function storeImage(userId, incoming, currentPath) {
  if (!incoming) {
    deleteUpload(currentPath);
    return null;
  }
  // Unchanged image: the browser sends back the path it already has
  if (incoming.startsWith("/uploads/") || /^https:\/\//i.test(incoming)) return currentPath || incoming;

  const saved = await saveImage("m-" + userId, incoming);
  deleteUpload(currentPath);
  return saved;
}

/* =========================================================
   MANUFACTURERS  (mounted at /api/manufacturers)
========================================================= */

const manufacturers = express.Router();

manufacturers.use(async (req, res, next) => {
  try {
    await manufacturerSocialColumnsReady;
    next();
  } catch (error) {
    next(error);
  }
});

// Public: everyone can browse the marketplace
manufacturers.get("/", async (req, res) => {
  const clauses=["1=1"]; const params=[];
  if(req.query.q){clauses.push("(LOWER(mp.name) LIKE ? OR LOWER(mp.description) LIKE ?)");const q="%"+text(req.query.q,80).toLowerCase()+"%";params.push(q,q);}
  if(req.query.city){clauses.push("LOWER(mp.city)=LOWER(?)");params.push(text(req.query.city,80));}
  if(req.query.category){clauses.push("LOWER(mp.categories) LIKE ?");params.push("%"+text(req.query.category,40).toLowerCase()+"%");}
  if(req.query.verified==="true") clauses.push("vs.status='approved' AND (vs.expires_at IS NULL OR vs.expires_at::timestamp > (NOW() AT TIME ZONE 'UTC'))");
  const rows=await db.prepare(`SELECT mp.*, vs.status AS verification_status,vs.expires_at AS verification_expires_at,
    (vs.status='approved' AND (vs.expires_at IS NULL OR vs.expires_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AND EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='premium' AND s.status='active' AND (s.starts_at IS NULL OR s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC'))) AS premium_active,
    (vs.status='approved' AND (vs.expires_at IS NULL OR vs.expires_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AND EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='verified' AND s.status='active' AND s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC') AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC'))) AS verified_plan_active FROM manufacturer_profiles mp JOIN users u ON u.id=mp.user_id LEFT JOIN LATERAL (
    SELECT status,expires_at
    FROM verification_submissions
    WHERE manufacturer_id=mp.id
    ORDER BY created_at DESC, id DESC
    LIMIT 1
) vs ON TRUE WHERE u.deleted_at IS NULL AND ${clauses.join(" AND ")}
    ORDER BY
      premium_active DESC,
      verified_plan_active DESC,
      COALESCE((u.last_login_at::timestamp >= (NOW() AT TIME ZONE 'UTC') - INTERVAL '30 days'), FALSE) DESC,
      u.last_login_at::timestamp DESC NULLS LAST,
      (vs.status='approved' AND (vs.expires_at IS NULL OR vs.expires_at::timestamp > (NOW() AT TIME ZONE 'UTC'))) DESC,
      mp.created_at DESC
    LIMIT 200`).all(...params);
  res.json({ manufacturers: rows.map((r) => manufacturerToApi(r, false)) });
});

// The logged-in manufacturer's own profile (must come before "/:id")
manufacturers.get("/me", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const row = await db.prepare("SELECT mp.*, vs.status AS verification_status,vs.expires_at AS verification_expires_at,EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='premium' AND s.status='active' AND (s.starts_at IS NULL OR s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AS premium_active FROM manufacturer_profiles mp LEFT JOIN LATERAL (SELECT status,expires_at FROM verification_submissions WHERE manufacturer_id=mp.id ORDER BY created_at DESC, id DESC LIMIT 1) vs ON TRUE WHERE mp.user_id = ?")
    .get(req.user.id);
  res.json({ profile: row ? manufacturerToApi(row, true) : null });
});

manufacturers.put("/me", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const body = req.body || {};

  const name = text(body.name, 100);
  const description = text(body.description, 2000);
  const country = text(body.country, 60);
  const city = text(body.city, 80);
  const address = text(body.address, 200);
  const years = wholeNumber(body.years);
  const moq = wholeNumber(body.moq);
  const price = wholeNumber(body.price);
  const categories = (Array.isArray(body.categories) ? body.categories : [])
    .map((c) => text(c, 40))
    .filter(Boolean)
    .slice(0, 12);
  const instagram = socialProfileUrl(body.instagram, "instagram.com");
  const tiktok = socialProfileUrl(body.tiktok, "tiktok.com");

  if (!name || !description || !country || !city || years === null ||
      moq === null || price === null || categories.length === 0) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }
  if (instagram === null || tiktok === null) {
    return res.status(400).json({ error: "Enter a valid Instagram or TikTok username or profile link." });
  }

  const existing = await db.prepare("SELECT mp.*, vs.status AS verification_status,vs.expires_at AS verification_expires_at,EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='premium' AND s.status='active' AND (s.starts_at IS NULL OR s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AS premium_active FROM manufacturer_profiles mp LEFT JOIN LATERAL (SELECT status,expires_at FROM verification_submissions WHERE manufacturer_id=mp.id ORDER BY created_at DESC, id DESC LIMIT 1) vs ON TRUE WHERE mp.user_id = ?")
    .get(req.user.id);

  let imagePath;
  try {
    imagePath = await storeImage(
      req.user.id,
      String(body.profileImage || ""),
      existing ? existing.profile_image : null
    );
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  if (existing) {
    await db.prepare(
      `UPDATE manufacturer_profiles
       SET name=?, years=?, description=?, categories=?, moq=?, price=?,
           country=?, city=?, address=?, profile_image=?, instagram=?, tiktok=?, updated_at=NOW()
       WHERE user_id=?`
    ).run(name, years, description, JSON.stringify(categories), moq, price,
          country, city, address, imagePath, instagram, tiktok, req.user.id);
  } else {
    await db.prepare(
      `INSERT INTO manufacturer_profiles
       (user_id, name, years, description, categories, moq, price,
        country, city, address, profile_image, instagram, tiktok)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`
    ).run(req.user.id, name, years, description, JSON.stringify(categories),
          moq, price, country, city, address, imagePath, instagram, tiktok);
  }

  const row = await db.prepare("SELECT mp.*, vs.status AS verification_status,vs.expires_at AS verification_expires_at,EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='premium' AND s.status='active' AND (s.starts_at IS NULL OR s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AS premium_active FROM manufacturer_profiles mp LEFT JOIN LATERAL (SELECT status,expires_at FROM verification_submissions WHERE manufacturer_id=mp.id ORDER BY created_at DESC, id DESC LIMIT 1) vs ON TRUE WHERE mp.user_id = ?")
    .get(req.user.id);

  res.json({
    profile: manufacturerToApi(row, true),
    user: await publicUser(await getUser(req.user.id)),
    created: !existing,
  });
});

// Public: one manufacturer's profile page
manufacturers.get("/:id", async (req, res) => {
  const row = await db.prepare("SELECT mp.*, vs.status AS verification_status,vs.expires_at AS verification_expires_at,EXISTS(SELECT 1 FROM manufacturer_subscriptions s WHERE s.manufacturer_id=mp.id AND s.plan_code='premium' AND s.status='active' AND (s.starts_at IS NULL OR s.starts_at::timestamp <= (NOW() AT TIME ZONE 'UTC')) AND s.ends_at::timestamp > (NOW() AT TIME ZONE 'UTC')) AS premium_active FROM manufacturer_profiles mp JOIN users u ON u.id=mp.user_id LEFT JOIN LATERAL (SELECT status,expires_at FROM verification_submissions WHERE manufacturer_id=mp.id ORDER BY created_at DESC, id DESC LIMIT 1) vs ON TRUE WHERE mp.id = ? AND u.deleted_at IS NULL")
    .get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Manufacturer not found." });
  res.json({ profile: manufacturerToApi(row, false, true) });
});

/* =========================================================
   BRANDS  (mounted at /api/brands)
========================================================= */

const brands = express.Router();

function brandToApi(row) {
  const data = JSON.parse(row.data || "{}");
  return Object.assign({ id: row.id, userId: row.user_id }, data, {
    location: `${data.city}, ${data.country}`,
  });
}

brands.get("/me", requireAuth, requireRole("brand"), async (req, res) => {
  const row = await db.prepare("SELECT * FROM brand_profiles WHERE user_id = ?")
    .get(req.user.id);
  res.json({ profile: row ? brandToApi(row) : null });
});

brands.put("/me", requireAuth, requireRole("brand"), async (req, res) => {
  const body = req.body || {};

  const data = {
    brandName: text(body.brandName, 100),
    category: text(body.category, 40),
    description: text(body.description, 2000),
    country: text(body.country, 60),
    city: text(body.city, 80),
    website: text(body.website, 200),
    instagram: text(body.instagram, 100),
    tiktok: text(body.tiktok, 100),
  };

  if (!data.brandName || !data.category || !data.description ||
      !data.country || !data.city) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }

  const existing = await db.prepare("SELECT id FROM brand_profiles WHERE user_id = ?")
    .get(req.user.id);

  if (existing) {
    await db.prepare(
      "UPDATE brand_profiles SET data=?, updated_at=NOW() WHERE user_id=?"
    ).run(JSON.stringify(data), req.user.id);
  } else {
    await db.prepare("INSERT INTO brand_profiles (user_id, data) VALUES (?, ?)")
      .run(req.user.id, JSON.stringify(data));
  }

  const row = await db.prepare("SELECT * FROM brand_profiles WHERE user_id = ?")
    .get(req.user.id);

  res.json({
    profile: brandToApi(row),
    user: await publicUser(await getUser(req.user.id)),
    created: !existing,
  });
});
// Public: one brand's profile page
brands.get("/:id", async (req, res) => {
  const row = await db.prepare(
    `SELECT bp.*
     FROM brand_profiles bp
     JOIN users u ON u.id = bp.user_id
     WHERE bp.id = ? AND u.deleted_at IS NULL`
  ).get(Number(req.params.id));

  if (!row) {
    return res.status(404).json({ error: "Brand not found." });
  }

  res.json({ profile: brandToApi(row) });
});

module.exports = { manufacturers, brands, manufacturerToApi };
