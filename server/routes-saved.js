const express = require("express");
const db = require("./db");
const { requireAuth } = require("./auth");
const { manufacturerToApi } = require("./routes-profiles");

const router = express.Router();
router.use(requireAuth, (req, res, next) => {
  if (!["brand", "manufacturer"].includes(req.user.accountType)) {
    return res.status(403).json({ error: "Not allowed for this account type." });
  }
  next();
});

// Full list for the Saved page
router.get("/", async (req, res) => {
  const rows = await db.prepare(
    `SELECT mp.* FROM saved_manufacturers s
     JOIN manufacturer_profiles mp ON mp.id = s.manufacturer_id
     WHERE s.user_id = ? ORDER BY mp.name`
  ).all(req.user.id);
  res.json({ manufacturers: rows.map((r) => manufacturerToApi(r, false)) });
});

// Just the ids, so the marketplace can mark saved ones
router.get("/ids", async (req, res) => {
  const rows = await db.prepare("SELECT manufacturer_id FROM saved_manufacturers WHERE user_id = ?")
    .all(req.user.id);
  res.json({ ids: rows.map((r) => r.manufacturer_id) });
});

router.put("/:id", async (req, res) => {
  const id = Number(req.params.id);
  const exists = await db.prepare("SELECT 1 FROM manufacturer_profiles WHERE id = ?").get(id);
  if (!exists) return res.status(404).json({ error: "Manufacturer not found." });
  await db.prepare(
    "INSERT OR IGNORE INTO saved_manufacturers (user_id, manufacturer_id) VALUES (?, ?)"
  ).run(req.user.id, id);
  res.json({ saved: true });
});

router.delete("/:id", async (req, res) => {
  await db.prepare(
    "DELETE FROM saved_manufacturers WHERE user_id = ? AND manufacturer_id = ?"
  ).run(req.user.id, Number(req.params.id));
  res.json({ saved: false });
});

module.exports = router;
