const express = require("express");
const db = require("./db");
const { requireAuth, requireRole } = require("./auth");
const { saveImage, deleteUpload } = require("./uploads");

const router = express.Router();

function text(value, max) {
  return String(value == null ? "" : value).trim().slice(0, max);
}

function productToApi(row) {
  const images = JSON.parse(row.images || "[]");
  return {
    id: row.id,
    manufacturerId: row.manufacturer_id,
    name: row.name,
    category: row.category,
    description: row.description,
    image: images[0] || "",
    images: images,
    moq: row.moq,
    price: row.price,
    productionType: row.production_type,
    createdAt: row.created_at,
  };
}

async function myProfile(userId) {
  return await db.prepare("SELECT * FROM manufacturer_profiles WHERE user_id = ?").get(userId);
}

// Public: products of one manufacturer (by manufacturer profile id)
router.get("/", async (req, res) => {
  const clauses = ["1=1"];
  const params = [];
  const manufacturerId = Number(req.query.manufacturerId);
  if (Number.isInteger(manufacturerId) && manufacturerId > 0) { clauses.push("p.manufacturer_id=?"); params.push(manufacturerId); }
  if (req.query.category) { clauses.push("LOWER(p.category)=LOWER(?)"); params.push(text(req.query.category,40)); }
  if (req.query.q) { clauses.push("(LOWER(p.name) LIKE ? OR LOWER(p.description) LIKE ?)"); const q="%"+text(req.query.q,80).toLowerCase()+"%"; params.push(q,q); }
  if (req.query.maxPrice && Number.isFinite(Number(req.query.maxPrice))) { clauses.push("p.price<=?"); params.push(Number(req.query.maxPrice)); }
  if (req.query.maxMoq && Number.isFinite(Number(req.query.maxMoq))) { clauses.push("p.moq<=?"); params.push(Number(req.query.maxMoq)); }
  const rows = await db.prepare(`SELECT p.* FROM products p JOIN manufacturer_profiles mp ON mp.id=p.manufacturer_id JOIN users u ON u.id=mp.user_id WHERE u.deleted_at IS NULL AND ${clauses.join(" AND ")} ORDER BY p.id DESC LIMIT 200`).all(...params);
  res.json({ products: rows.map(productToApi) });
});

// The logged-in manufacturer's own catalog
router.get("/mine", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const profile = await myProfile(req.user.id);
  const rows = profile
    ? await db.prepare("SELECT * FROM products WHERE manufacturer_id = ? ORDER BY id DESC").all(profile.id)
    : [];
  res.json({ products: rows.map(productToApi) });
});

// Public: one product, with a little about who makes it
router.get("/:id", async (req, res) => {
  const row = await db.prepare("SELECT p.* FROM products p JOIN manufacturer_profiles mp ON mp.id=p.manufacturer_id JOIN users u ON u.id=mp.user_id WHERE p.id = ? AND u.deleted_at IS NULL").get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Product not found." });

  const maker = await db.prepare("SELECT mp.id, mp.user_id, mp.name, mp.city, mp.country, (vs.status='approved') AS verified FROM manufacturer_profiles mp LEFT JOIN verification_submissions vs ON vs.manufacturer_id=mp.id WHERE mp.id = ?")
    .get(row.manufacturer_id);

  res.json({
    product: Object.assign(productToApi(row), {
      manufacturer: {
        id: maker.id,
        userId: maker.user_id,
        name: maker.name,
        verified: !!maker.verified,
        location: `${maker.city}, ${maker.country}`,
      },
    }),
  });
});

router.post("/", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const profile = await myProfile(req.user.id);
  if (!profile) {
    return res.status(400).json({ error: "Please complete your manufacturer profile before adding products." });
  }

  const body = req.body || {};
  const name = text(body.name, 120);
  const category = text(body.category, 40);
  const description = text(body.description, 2000);
  const productionType = text(body.productionType, 60);
  const moq = Number(body.moq);
  const price = Number(body.price);
  const incoming = Array.isArray(body.images) ? body.images : [];

  if (!name || !category || !description || !productionType ||
      !Number.isInteger(moq) || moq < 1 || !Number.isInteger(price) || price < 0) {
    return res.status(400).json({ error: "Please fill in all fields." });
  }
  if (incoming.length < 1) {
    return res.status(400).json({ error: "Please select at least one product image." });
  }
  if (incoming.length > 6) {
    return res.status(400).json({ error: "You can upload a maximum of 6 images." });
  }

  const saved = [];
  try {
    for (const dataUrl of incoming) saved.push(await saveImage("p-" + profile.id, dataUrl));
  } catch (err) {
    saved.forEach(deleteUpload); // don't leave half-uploaded files behind
    return res.status(400).json({ error: err.message });
  }

  const result = await db.prepare(
    `INSERT INTO products (manufacturer_id, name, category, description, images, moq, price, production_type)
     VALUES (?,?,?,?,?,?,?,?)`
  ).run(profile.id, name, category, description, JSON.stringify(saved), moq, price, productionType);

  const row = await db.prepare("SELECT * FROM products WHERE id = ?").get(result.lastInsertRowid);
  res.status(201).json({ product: productToApi(row) });
});

router.delete("/:id", requireAuth, requireRole("manufacturer"), async (req, res) => {
  const profile = await myProfile(req.user.id);
  const row = profile && await db.prepare("SELECT * FROM products WHERE id = ? AND manufacturer_id = ?")
    .get(Number(req.params.id), profile.id);
  if (!row) return res.status(404).json({ error: "Product not found." });

  await db.prepare("DELETE FROM products WHERE id = ?").run(row.id);
  JSON.parse(row.images || "[]").forEach(deleteUpload);
  res.json({ ok: true });
});

module.exports = router;
