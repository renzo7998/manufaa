const express = require("express");
const db = require("./db");
const { requireAuth } = require("./auth");
const { notifyUser } = require("./realtime");
const { saveImage } = require("./uploads");

// Additive migration only: existing text messages and conversations are untouched.
const imageColumnReady = db.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS image_url TEXT").catch(err => {
  console.error("Could not ensure messages.image_url column:", err.message);
  throw err;
});

const router = express.Router();
router.use(requireAuth);

const HAS_MESSAGES = "EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)";

function messageToApi(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    text: row.text,
    imageUrl: row.image_url || "",
    createdAt: row.created_at,
  };
}

// The conversation, but only if this user is one of its two people
async function conversationFor(conversationId, userId) {
  return await db.prepare(
    `SELECT c.*, mp.user_id AS manufacturer_user_id
     FROM conversations c
     JOIN manufacturer_profiles mp ON mp.id = c.manufacturer_id
     WHERE c.id = ? AND (c.brand_user_id = ? OR mp.user_id = ?)`
  ).get(conversationId, userId, userId);
}

function cleanText(value) {
  return String(value == null ? "" : value).trim().slice(0, 2000);
}

async function addMessage(conversation, senderId, text) {
  const result = await db.prepare("INSERT INTO messages (conversation_id, sender_id, text) VALUES (?, ?, ?)")
    .run(conversation.id, senderId, text);
  const row = await db.prepare("SELECT * FROM messages WHERE id = ?").get(result.lastInsertRowid);
  const message = messageToApi(row);

  // Push to both people (sender's other open tabs too)
  notifyUser(conversation.brand_user_id, "message", message);
  notifyUser(conversation.manufacturer_user_id, "message", message);
  return message;
}

/* ---------- list my conversations ---------- */
router.get("/", async (req, res) => {
  const userId = req.user.id;
  const isBrand = req.user.accountType === "brand";

  const common = `
    (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_text,
    (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
    (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id
        AND sender_id != ? AND read_at IS NULL) AS unread`;

  let rows;

  if (isBrand) {
    rows = await db.prepare(
      `SELECT c.id, c.manufacturer_id, mp.name AS other_name,
              mp.profile_image AS other_image, (vs.status='approved') AS other_verified,
              NULL AS brand_id,
              (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_text,
              (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
              (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id
                 AND sender_id != ? AND read_at IS NULL) AS unread
       FROM conversations c
       JOIN manufacturer_profiles mp ON mp.id = c.manufacturer_id
       LEFT JOIN verification_submissions vs ON vs.manufacturer_id = mp.id
       WHERE c.brand_user_id = ? AND ${HAS_MESSAGES}
       ORDER BY last_at DESC, c.id DESC`
    ).all(userId, userId);
  } else {
    // Conversations where this manufacturer is the recipient of a brand message.
    const incoming = await db.prepare(
      `SELECT c.id, c.manufacturer_id,
              COALESCE(bp.data::jsonb ->> 'brandName', other_user.name) AS other_name,
              COALESCE(bp.data::jsonb ->> 'profileImage',
                       bp.data::jsonb ->> 'logo',
                       bp.data::jsonb ->> 'brandLogo', '') AS other_image,
              false AS other_verified, bp.id AS brand_id, 'brand' AS other_type,
              'brand-public.html?id=' || COALESCE(bp.id, other_user.id) AS other_profile_url,
              (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_text,
              (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
              (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id
                 AND sender_id != ? AND read_at IS NULL) AS unread
       FROM conversations c
       JOIN manufacturer_profiles own_mp ON own_mp.id = c.manufacturer_id
       JOIN users other_user ON other_user.id = c.brand_user_id
       LEFT JOIN brand_profiles bp ON bp.user_id = other_user.id
       WHERE own_mp.user_id = ? AND other_user.id != ? AND ${HAS_MESSAGES}`
    ).all(userId, userId, userId);

    // Conversations this manufacturer initiated with another manufacturer.
    const outgoing = await db.prepare(
      `SELECT c.id, c.manufacturer_id, target_mp.name AS other_name,
              COALESCE(target_mp.profile_image, '') AS other_image,
              (target_vs.status='approved') AS other_verified,
              NULL AS brand_id, 'manufacturer' AS other_type,
              'manufacturer.html?id=' || target_mp.id AS other_profile_url,
              (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_text,
              (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
              (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id
                 AND sender_id != ? AND read_at IS NULL) AS unread
       FROM conversations c
       JOIN manufacturer_profiles target_mp ON target_mp.id = c.manufacturer_id
       LEFT JOIN verification_submissions target_vs ON target_vs.manufacturer_id = target_mp.id
       WHERE c.brand_user_id = ? AND target_mp.user_id != ? AND ${HAS_MESSAGES}`
    ).all(userId, userId, userId);

    rows = incoming.concat(outgoing).sort((a, b) => {
      const aTime = String(a.last_at || "");
      const bTime = String(b.last_at || "");
      return bTime.localeCompare(aTime) || Number(b.id) - Number(a.id);
    });
  }

  res.json({
    conversations: rows.map((r) => ({
      id: r.id,
      manufacturerId: r.manufacturer_id,
      brandId: r.brand_id || null,
      name: r.other_name,
      image: r.other_image || "",
      verified: !!r.other_verified,
      otherType: r.other_type || (isBrand ? "manufacturer" : "brand"),
      profileUrl: r.other_profile_url || null,
      lastMessage: r.last_text,
      lastAt: r.last_at,
      unread: r.unread,
    })),
  });
});

/* ---------- brands and manufacturers can open a manufacturer conversation ---------- */
router.get("/with/:manufacturerId", async (req, res) => {
  if (!["brand", "manufacturer"].includes(req.user.accountType)) {
    return res.status(403).json({
      error: "Not allowed for this account type."
    });
  }

  const manufacturer = await db.prepare(
    "SELECT mp.id, mp.user_id, mp.name, mp.city, mp.country, mp.profile_image, (vs.status='approved') AS verified FROM manufacturer_profiles mp LEFT JOIN verification_submissions vs ON vs.manufacturer_id=mp.id WHERE mp.id = ?"
  ).get(Number(req.params.manufacturerId));

  if (!manufacturer) {
    return res.status(404).json({ error: "Manufacturer not found." });
  }

  if (
    req.user.accountType === "manufacturer" &&
    Number(manufacturer.user_id) === Number(req.user.id)
  ) {
    return res.status(400).json({
      error: "You can’t start a conversation with your own profile."
    });
  }

  const existing = await db.prepare(
    "SELECT id FROM conversations WHERE brand_user_id = ? AND manufacturer_id = ?"
  ).get(req.user.id, manufacturer.id);

  res.json({
    conversationId: existing ? existing.id : null,
    manufacturer: {
      id: manufacturer.id,
      name: manufacturer.name,
      location: `${manufacturer.city}, ${manufacturer.country}`,
      image: manufacturer.profile_image || "",
      verified: !!manufacturer.verified,
    },
  });
});

/* ---------- a brand or manufacturer sends the first message ---------- */
router.post("/start", async (req, res) => {
  if (!["brand", "manufacturer"].includes(req.user.accountType)) return res.status(403).json({ error: "Not allowed for this account type." });
  const text = cleanText(req.body.text);
  const manufacturerId = Number(req.body.manufacturerId);
  if (!text) return res.status(400).json({ error: "Please write a message." });

  const manufacturer = await db.prepare("SELECT id, user_id FROM manufacturer_profiles WHERE id = ?")
    .get(manufacturerId);
  if (!manufacturer) return res.status(404).json({ error: "Manufacturer not found." });
  if (req.user.accountType === "manufacturer" && Number(manufacturer.user_id) === Number(req.user.id)) return res.status(400).json({ error: "You can’t start a conversation with your own profile." });

  let conversation = await db.prepare("SELECT id FROM conversations WHERE brand_user_id = ? AND manufacturer_id = ?")
    .get(req.user.id, manufacturerId);
  if (!conversation) {
    const result = await db.prepare("INSERT INTO conversations (brand_user_id, manufacturer_id) VALUES (?, ?)")
      .run(req.user.id, manufacturerId);
    conversation = { id: Number(result.lastInsertRowid) };
  }

  const full = await conversationFor(conversation.id, req.user.id);
  const message = await addMessage(full, req.user.id, text);
  res.status(201).json({ conversationId: conversation.id, message });
});

/* ---------- read a conversation ---------- */
router.get("/:id/messages", async (req, res) => {
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });

  await db.prepare(
    `UPDATE messages SET read_at = NOW()
     WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL`
  ).run(conversation.id, req.user.id);

  const rows = await db.prepare("SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC")
    .all(conversation.id);
  res.json({ messages: rows.map(messageToApi) });
});

/* ---------- send a message ---------- */
router.post("/:id/messages", async (req, res) => {
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });

  await imageColumnReady;
  const text = cleanText(req.body.text);
  let imageUrl = "";
  if (req.body.image) {
    try { imageUrl = await saveImage("chat-" + req.user.id, req.body.image); }
    catch (err) { return res.status(400).json({ error: err.message }); }
  }
  if (!text && !imageUrl) return res.status(400).json({ error: "Write a message or attach an image." });
  const result = await db.prepare("INSERT INTO messages (conversation_id, sender_id, text, image_url) VALUES (?, ?, ?, ?)")
    .run(conversation.id, req.user.id, text, imageUrl);
  const row = await db.prepare("SELECT * FROM messages WHERE id = ?").get(result.lastInsertRowid);
  const message = messageToApi(row);
  notifyUser(conversation.brand_user_id, "message", message);
  notifyUser(conversation.manufacturer_user_id, "message", message);
  res.status(201).json({ message });
});

/* ---------- numbers for the dashboards ---------- */
const dashboard = express.Router();
dashboard.get("/", requireAuth, async (req, res) => {
  const userId = req.user.id;

  if (req.user.accountType === "brand") {
    const conversations = await db.prepare(
      `SELECT COUNT(*) AS n FROM conversations c
       WHERE c.brand_user_id = ? AND ${HAS_MESSAGES}`
    ).get(userId).n;
    const unread = await db.prepare(
      `SELECT COUNT(*) AS n FROM messages m
       JOIN conversations c ON c.id = m.conversation_id
       WHERE c.brand_user_id = ? AND m.sender_id != ? AND m.read_at IS NULL`
    ).get(userId, userId).n;
    return res.json({ conversations, unread });
  }

  const conversations = await db.prepare(
    `SELECT COUNT(*) AS n FROM conversations c
     JOIN manufacturer_profiles mp ON mp.id = c.manufacturer_id
     WHERE (mp.user_id = ? OR c.brand_user_id = ?) AND ${HAS_MESSAGES}`
  ).get(userId, userId).n;
  const unread = await db.prepare(
    `SELECT COUNT(*) AS n FROM messages m
     JOIN conversations c ON c.id = m.conversation_id
     JOIN manufacturer_profiles mp ON mp.id = c.manufacturer_id
     WHERE (mp.user_id = ? OR c.brand_user_id = ?) AND m.sender_id != ? AND m.read_at IS NULL`
  ).get(userId, userId, userId).n;
  const products = await db.prepare(
    `SELECT COUNT(*) AS n FROM products p
     JOIN manufacturer_profiles mp ON mp.id = p.manufacturer_id
     WHERE mp.user_id = ?`
  ).get(userId).n;
  res.json({ conversations, unread, products });
});

module.exports = { chat: router, dashboard };
