const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./db");
const { signToken, requireAuth } = require("./auth");
const { publicUser } = require("./users");

const router = express.Router();

router.post("/signup", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const accountType = req.body.accountType;

  if (!name || !email || !password || !accountType) {
    return res.status(400).json({ error: "Please complete all required fields." });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "Password must be at least 6 characters." });
  }
  if (!["brand", "manufacturer"].includes(accountType)) {
    return res.status(400).json({ error: "Invalid account type." });
  }

  const exists = await db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (exists) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = await db.prepare(
     "INSERT INTO users (name, email, password_hash, account_type, last_login_at) VALUES (?, ?, ?, ?, NOW())"
    )
    .run(name, email, hash, accountType);

  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
  res.status(201).json({ token: signToken(user), user: await publicUser(user) });
});

router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({ error: "Please enter your email and password." });
  }

  const user = await db.prepare("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL").get(email);
  // Same message for both cases so attackers can't tell which emails exist
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Incorrect email or password." });
  }

  if (user.deleted_at || user.is_suspended) return res.status(403).json({ error: "This account is unavailable. Contact MANUFA support." });
  await db.prepare("UPDATE users SET last_login_at=NOW() WHERE id=?").run(user.id);
  res.json({ token: signToken(user), user: await publicUser(user) });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (!user) return res.status(401).json({ error: "Account not found." });
  res.json({ user: await publicUser(user) });
});

module.exports = router;
