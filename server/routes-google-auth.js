const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const db = require("./db");
const { signToken } = require("./auth");
const { publicUser } = require("./users");

const router = express.Router();
const STATE_ISSUER = "manufa-google-oauth";
const STATE_AUDIENCE = "manufa-google-oauth";
const COOKIE_NAME = "manufa_google_oauth";
const DEFAULT_APP_ORIGINS = [
  "https://renzo7998.github.io",
  "https://manufaa.pages.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];

function appOrigins() {
  const configured = (process.env.APP_ORIGINS || "").split(",").map(value => value.trim()).filter(Boolean);
  return new Set([...DEFAULT_APP_ORIGINS, ...configured]);
}

function oauthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const callbackUrl = process.env.GOOGLE_CALLBACK_URL ||
    (process.env.NODE_ENV === "production" ? "" : "http://localhost:3000/api/auth/google/callback");
  return clientId && clientSecret && callbackUrl ? { clientId, clientSecret, callbackUrl } : null;
}

function readCookie(req, name) {
  const header = req.headers.cookie || "";
  const item = header.split(";").map(value => value.trim()).find(value => value.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : "";
}

function stateSecret() {
  return process.env.GOOGLE_STATE_SECRET || process.env.JWT_SECRET || "dev-only-secret-change-me";
}

function popupResult(res, origin, payload) {
  const safePayload = JSON.stringify(payload).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const safeOrigin = JSON.stringify(origin);
  res.set("Cache-Control", "no-store");
  res.type("html").send(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MANUFA sign in</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#090a0a;color:#f5f3ef;font:15px Arial,sans-serif"><p id="result">Returning to MANUFA…</p><script>(function(){var result=${safePayload};var target=${safeOrigin};if(window.opener){window.opener.postMessage(result,target);window.close();}else{document.getElementById("result").textContent=result.error||"Sign in complete. You may close this window.";}})();</script></body></html>`);
}

router.get("/", (req, res) => {
  const config = oauthConfig();
  const mode = req.query.mode === "signup" ? "signup" : "login";
  const accountType = req.query.accountType;
  const returnOrigin = String(req.query.origin || "");
  if (!appOrigins().has(returnOrigin)) return res.status(400).send("This MANUFA app origin is not configured for Google sign-in.");
  if (mode === "signup" && !["brand", "manufacturer"].includes(accountType)) return res.status(400).send("Choose Brand or Manufacturer before continuing with Google.");
  if (mode === "signup" && req.query.terms !== "1") return res.status(400).send("Accept MANUFA's terms before creating an account.");
  if (!config) return popupResult(res, returnOrigin, { type: "MANUFA_GOOGLE_AUTH", error: "Google sign-in is not configured on this server yet." });

  const nonce = crypto.randomBytes(32).toString("base64url");
  const state = jwt.sign({ purpose: "google-auth", nonce, mode, accountType, returnOrigin, remember: req.query.remember === "1" }, stateSecret(), {
    expiresIn: "5m", issuer: STATE_ISSUER, audience: STATE_AUDIENCE
  });
  res.cookie(COOKIE_NAME, nonce, {
    httpOnly: true,
    secure: callbackSecure(config.callbackUrl),
    sameSite: "lax",
    maxAge: 5 * 60 * 1000,
    path: "/api/auth/google"
  });
  const authorize = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authorize.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.callbackUrl,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account"
  }).toString();
  res.redirect(authorize.toString());
});

function callbackSecure(callbackUrl) {
  return callbackUrl.startsWith("https://");
}

let googleKeysCache = null;
let googleKeysCacheUntil = 0;
async function googlePublicKey(kid) {
  if (!googleKeysCache || Date.now() > googleKeysCacheUntil) {
    const response = await fetch("https://www.googleapis.com/oauth2/v3/certs");
    if (!response.ok) throw new Error("Could not load Google's signing keys.");
    googleKeysCache = await response.json();
    const cacheControl = response.headers.get("cache-control") || "";
    const maxAge = Number((cacheControl.match(/max-age=(\d+)/i) || [])[1] || 3600);
    googleKeysCacheUntil = Date.now() + Math.min(maxAge, 86400) * 1000;
  }
  const jwk = (googleKeysCache.keys || []).find(key => key.kid === kid && key.kty === "RSA");
  if (!jwk) throw new Error("Google signing key was not recognized.");
  return crypto.createPublicKey({ key: jwk, format: "jwk" });
}

async function verifyGoogleIdToken(idToken, clientId) {
  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded || decoded.header.alg !== "RS256" || !decoded.header.kid) throw new Error("Google returned an invalid identity token.");
  const key = await googlePublicKey(decoded.header.kid);
  return jwt.verify(idToken, key, {
    algorithms: ["RS256"],
    audience: clientId,
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    clockTolerance: 5
  });
}

async function findOrCreateGoogleUser(googleUser, state) {
  const email = String(googleUser.email || "").trim().toLowerCase();
  if (!email || googleUser.email_verified !== true || !googleUser.sub) {
    throw new Error("Google must provide a verified email address to continue.");
  }

  let user = await db.prepare("SELECT * FROM users WHERE google_sub = ?").get(googleUser.sub);
  if (!user) user = await db.prepare("SELECT * FROM users WHERE lower(email) = ?").get(email);

  if (!user && state.mode === "login") {
    throw new Error("No MANUFA account is linked to this Google account. Create an account first.");
  }

  if (!user) {
    const accountType = state.accountType;
    if (!["brand", "manufacturer"].includes(accountType)) throw new Error("Choose an account type before creating your MANUFA account.");
    const passwordHash = bcrypt.hashSync(crypto.randomBytes(48).toString("base64url"), 10);
    const result = await db.prepare(
      "INSERT INTO users (name, email, password_hash, account_type, email_verified, google_sub, last_login_at) VALUES (?, ?, ?, ?, 1, ?, NOW())"
    ).run(String(googleUser.name || email.split("@")[0]).slice(0, 100), email, passwordHash, accountType, googleUser.sub);
    user = await db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid);
  } else {
    if (user.deleted_at || user.is_suspended) throw new Error("This account is unavailable. Contact MANUFA support.");
    if (user.google_sub && user.google_sub !== googleUser.sub) throw new Error("This email is linked to a different Google account.");
    if (!user.google_sub) {
      await db.prepare("UPDATE users SET google_sub = ?, email_verified = 1 WHERE id = ? AND google_sub IS NULL")
        .run(googleUser.sub, user.id);
      user = await db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
      if (!user || user.google_sub !== googleUser.sub) throw new Error("This email is linked to a different Google account.");
    }
    await db.prepare("UPDATE users SET last_login_at = NOW() WHERE id = ?").run(user.id);
    user = await db.prepare("SELECT * FROM users WHERE id = ?").get(user.id);
  }
  return user;
}

router.get("/callback", async (req, res) => {
  const config = oauthConfig();
  const nonceCookie = readCookie(req, COOKIE_NAME);
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: !!config && callbackSecure(config.callbackUrl), sameSite: "lax", path: "/api/auth/google" });
  let state;
  try {
    state = jwt.verify(String(req.query.state || ""), stateSecret(), { issuer: STATE_ISSUER, audience: STATE_AUDIENCE, algorithms: ["HS256"] });
  } catch {
    return res.status(400).send("Google sign-in could not be verified. Close this window and try again.");
  }
  const returnOrigin = appOrigins().has(state.returnOrigin) ? state.returnOrigin : "";
  if (!returnOrigin || !nonceCookie || nonceCookie !== state.nonce) return res.status(400).send("Google sign-in could not be verified. Close this window and try again.");
  if (req.query.error) return popupResult(res, returnOrigin, { type: "MANUFA_GOOGLE_AUTH", error: "Google sign-in was cancelled or could not be completed." });
  if (!config || !req.query.code) return popupResult(res, returnOrigin, { type: "MANUFA_GOOGLE_AUTH", error: "Google sign-in is not configured on this server yet." });

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code: String(req.query.code),
        client_id: config.clientId,
        client_secret: config.clientSecret,
        redirect_uri: config.callbackUrl,
        grant_type: "authorization_code"
      })
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.id_token) throw new Error("Google could not verify this sign-in.");
    const identity = await verifyGoogleIdToken(tokenData.id_token, config.clientId);
    const user = await findOrCreateGoogleUser(identity, state);
    const token = signToken(user);
    popupResult(res, returnOrigin, {
      type: "MANUFA_GOOGLE_AUTH",
      token,
      user: await publicUser(user),
      remember: state.mode === "signup" || state.remember === true
    });
  } catch (error) {
    popupResult(res, returnOrigin, { type: "MANUFA_GOOGLE_AUTH", error: error.message || "Google sign-in failed. Please try again." });
  }
});

module.exports = router;
