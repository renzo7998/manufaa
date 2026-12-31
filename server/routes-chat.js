const express = require("express");
const db = require("./db");
const { requireAuth } = require("./auth");
const { notifyUser } = require("./realtime");
const { saveImage } = require("./uploads");

// Additive migration only: existing text messages and conversations are untouched.
function logDatabaseInitializationError(label, error) {
  const code = typeof error?.code === "string" ? ` (database error code ${error.code})` : "";
  console.error(`Could not initialize ${label}${code}.`);
}

const imageColumnReady = db.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS image_url TEXT").catch(err => {
  logDatabaseInitializationError("messages.image_url column", err);
  throw err;
});
const editedColumnReady = db.query("ALTER TABLE messages ADD COLUMN IF NOT EXISTS edited_at TEXT").catch(err => {
  logDatabaseInitializationError("messages.edited_at column", err);
  throw err;
});
const messageColumnsReady = Promise.all([imageColumnReady, editedColumnReady]);
const conversationDeleteTableReady = db.query(`
  CREATE TABLE IF NOT EXISTS conversation_deletions (
    conversation_id BIGINT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (conversation_id, user_id)
  )`).catch(err => {
  logDatabaseInitializationError("conversation_deletions table", err);
  throw err;
});
const databaseReady = Promise.all([messageColumnsReady, conversationDeleteTableReady]);

const router = express.Router();
router.use(requireAuth);

const HAS_MESSAGES = "EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id = c.id)";
const MESSAGE_EDIT_LIMIT_MS = 12 * 60 * 60 * 1000;

function messageTimestampMs(value) {
  if (value instanceof Date) return value.getTime();
  const raw = String(value || "").trim();
  if (!raw) return NaN;
  const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  return Date.parse(hasTimezone ? raw : raw.replace(" ", "T") + "Z");
}

function messageIsEditable(createdAt, now = Date.now()) {
  const created = messageTimestampMs(createdAt);
  const age = now - created;
  return Number.isFinite(created) && age >= 0 && age <= MESSAGE_EDIT_LIMIT_MS;
}

function messageToApi(row) {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    senderId: row.sender_id,
    text: row.text,
    imageUrl: row.image_url || "",
    createdAt: row.created_at,
    editedAt: row.edited_at || "",
  };
}

async function notifyConversationMessage(conversation, message, senderId) {
  const senderResult = await db.query(`
    SELECT CASE WHEN u.account_type='manufacturer' THEN COALESCE(mp.name,u.name)
                ELSE COALESCE(bp.data::jsonb ->> 'brandName',u.name) END AS sender_name,
           CASE WHEN u.account_type='manufacturer' THEN COALESCE(mp.profile_image,'')
                ELSE COALESCE(bp.data::jsonb ->> 'profileImage',bp.data::jsonb ->> 'logo',bp.data::jsonb ->> 'brandLogo','') END AS sender_image
    FROM users u
    LEFT JOIN manufacturer_profiles mp ON mp.user_id=u.id
    LEFT JOIN brand_profiles bp ON bp.user_id=u.id
    WHERE u.id=$1 AND u.deleted_at IS NULL`, [senderId]);
  const sender = senderResult.rows[0] || {};
  const payload = { ...message, notification: { senderName: sender.sender_name || "MANUFA member", senderImage: sender.sender_image || "", preview: message.text || (message.imageUrl ? "Sent a photo" : "You received a new message.") } };
  notifyUser(conversation.brand_user_id, "message", payload);
  notifyUser(conversation.manufacturer_user_id, "message", payload);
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
  await messageColumnsReady;
  const result = await db.prepare("INSERT INTO messages (conversation_id, sender_id, text) VALUES (?, ?, ?)")
    .run(conversation.id, senderId, text);
  const row = await db.prepare("SELECT * FROM messages WHERE id = ?").get(result.lastInsertRowid);
  const message = messageToApi(row);
  await restoreConversation(conversation);

  // The Socket.IO room is private to each participant; notification details are minimal.
  await notifyConversationMessage(conversation, message, senderId);
  return message;
}

async function restoreConversation(conversation) {
  await conversationDeleteTableReady;
  await db.prepare("DELETE FROM conversation_deletions WHERE conversation_id = ? AND user_id IN (?, ?)")
    .run(conversation.id, conversation.brand_user_id, conversation.manufacturer_user_id);
}

/* ---------- list my conversations ---------- */
router.get("/", async (req, res) => {
  await conversationDeleteTableReady;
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
         AND NOT EXISTS (SELECT 1 FROM conversation_deletions cd WHERE cd.conversation_id = c.id AND cd.user_id = ?)
       ORDER BY last_at DESC, c.id DESC`
    ).all(userId, userId, userId);
  } else {
    // Conversations where this manufacturer is the recipient of a message from another account.
    const incoming = await db.prepare(
      `SELECT c.id, c.manufacturer_id,
              CASE WHEN other_user.account_type = 'manufacturer'
                   THEN COALESCE(other_mp.name, other_user.name)
                   ELSE COALESCE(bp.data::jsonb ->> 'brandName', other_user.name) END AS other_name,
              CASE WHEN other_user.account_type = 'manufacturer'
                   THEN COALESCE(other_mp.profile_image, '')
                   ELSE COALESCE(bp.data::jsonb ->> 'profileImage', bp.data::jsonb ->> 'logo', bp.data::jsonb ->> 'brandLogo', '') END AS other_image,
              CASE WHEN other_user.account_type = 'manufacturer'
                   THEN COALESCE((SELECT status FROM verification_submissions WHERE manufacturer_id = other_mp.id ORDER BY created_at DESC, id DESC LIMIT 1) = 'approved', false)
                   ELSE false END AS other_verified,
              CASE WHEN other_user.account_type = 'brand' THEN bp.id ELSE NULL END AS brand_id,
              other_user.account_type AS other_type,
              CASE WHEN other_user.account_type = 'manufacturer'
                   THEN 'manufacturer.html?id=' || COALESCE(other_mp.id, other_user.id)
                   ELSE 'brand-public.html?id=' || COALESCE(bp.id, other_user.id) END AS other_profile_url,
              (SELECT text FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_text,
              (SELECT created_at FROM messages WHERE conversation_id = c.id ORDER BY id DESC LIMIT 1) AS last_at,
              (SELECT COUNT(*) FROM messages WHERE conversation_id = c.id
                 AND sender_id != ? AND read_at IS NULL) AS unread
       FROM conversations c
       JOIN manufacturer_profiles own_mp ON own_mp.id = c.manufacturer_id
       JOIN users other_user ON other_user.id = c.brand_user_id
       LEFT JOIN brand_profiles bp ON bp.user_id = other_user.id
       LEFT JOIN manufacturer_profiles other_mp ON other_mp.user_id = other_user.id
       WHERE own_mp.user_id = ? AND other_user.id != ? AND ${HAS_MESSAGES}
         AND NOT EXISTS (SELECT 1 FROM conversation_deletions cd WHERE cd.conversation_id = c.id AND cd.user_id = ?)`
    ).all(userId, userId, userId, userId);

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
       WHERE c.brand_user_id = ? AND target_mp.user_id != ? AND ${HAS_MESSAGES}
         AND NOT EXISTS (SELECT 1 FROM conversation_deletions cd WHERE cd.conversation_id = c.id AND cd.user_id = ?)`
    ).all(userId, userId, userId, userId);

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

/* ---------- hide a conversation from this user's list ---------- */
router.delete("/:id", async (req, res) => {
  await conversationDeleteTableReady;
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  // Use query() here because this table has no id column for the adapter to RETURN.
  await db.query("INSERT INTO conversation_deletions (conversation_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING", [conversation.id, req.user.id]);
  res.status(204).end();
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
  await messageColumnsReady;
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

/* ---------- edit or delete one of the current user's messages ---------- */
router.patch("/:id/messages/:messageId", async (req, res) => {
  await messageColumnsReady;
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const text = cleanText(req.body.text);
  if (!text) return res.status(400).json({ error: "A message cannot be empty." });
  const existing = await db.prepare("SELECT * FROM messages WHERE id = ? AND conversation_id = ?")
    .get(Number(req.params.messageId), conversation.id);
  if (!existing || Number(existing.sender_id) !== Number(req.user.id)) return res.status(404).json({ error: "Message not found." });
  if (!messageIsEditable(existing.created_at)) return res.status(403).json({ error: "Messages can only be edited within 12 hours of being sent." });
  await db.prepare("UPDATE messages SET text = ?, edited_at = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') WHERE id = ?")
    .run(text, existing.id);
  const updated = messageToApi(await db.prepare("SELECT * FROM messages WHERE id = ?").get(existing.id));
  notifyUser(conversation.brand_user_id, "message-updated", updated);
  notifyUser(conversation.manufacturer_user_id, "message-updated", updated);
  res.json({ message: updated });
});

router.delete("/:id/messages/:messageId", async (req, res) => {
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });
  const existing = await db.prepare("SELECT id, sender_id FROM messages WHERE id = ? AND conversation_id = ?")
    .get(Number(req.params.messageId), conversation.id);
  if (!existing || Number(existing.sender_id) !== Number(req.user.id)) return res.status(404).json({ error: "Message not found." });
  await db.prepare("DELETE FROM messages WHERE id = ?").run(existing.id);
  const payload = { conversationId: conversation.id, id: existing.id };
  notifyUser(conversation.brand_user_id, "message-deleted", payload);
  notifyUser(conversation.manufacturer_user_id, "message-deleted", payload);
  res.json({ deleted: true });
});

/* ---------- send a message ---------- */
router.post("/:id/messages", async (req, res) => {
  const conversation = await conversationFor(Number(req.params.id), req.user.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found." });

  await messageColumnsReady;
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
  await restoreConversation(conversation);
  await notifyConversationMessage(conversation, message, req.user.id);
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

module.exports = { chat: router, dashboard, databaseReady };
