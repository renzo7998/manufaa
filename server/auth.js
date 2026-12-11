const jwt = require("jsonwebtoken");

const SECRET = process.env.JWT_SECRET || "dev-only-secret-change-me";
if (!process.env.JWT_SECRET) {
  console.warn("WARNING: JWT_SECRET is not set. Using an insecure dev secret. Set JWT_SECRET before going live.");
}

function signToken(user) {
  return jwt.sign(
    { id: user.id, accountType: user.account_type, authVersion: Number(user.auth_version || 0) },
    SECRET,
    { expiresIn: "7d" }
  );
}

function verifyToken(token) {
  return jwt.verify(token, SECRET);
}

// Express middleware: requires a valid "Authorization: Bearer <token>"
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Please log in." });
  try {
    req.user = verifyToken(token);
    const db = require("./db");
    const account = await db.prepare("SELECT is_suspended, deleted_at, auth_version FROM users WHERE id=?").get(req.user.id);
    if (!account || account.is_suspended || account.deleted_at) return res.status(403).json({ error: "This account is unavailable. Contact MANUFA support." });
    if (Number(account.auth_version || 0) !== Number(req.user.authVersion || 0)) return res.status(401).json({ error: "Your session has been revoked. Please log in again." });
    next();
  } catch (err) {
    res.status(401).json({ error: "Your session has expired. Please log in again." });
  }
}

function requireRole(role) {
  return function (req, res, next) {
    if (req.user.accountType !== role) {
      return res.status(403).json({ error: "Not allowed for this account type." });
    }
    next();
  };
}

module.exports = { signToken, verifyToken, requireAuth, requireRole };
