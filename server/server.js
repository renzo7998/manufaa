require("dotenv").config();
require("./async-errors");
const express = require("express");
const cors = require("cors");
const http = require("http");
const path = require("path");
const db = require("./db");

const realtime = require("./realtime");

const app = express();
// Render sits behind one trusted reverse proxy; use the forwarded client IP for login throttling.
app.set("trust proxy", 1);

const defaultAllowedOrigins = [
  "https://renzo7998.github.io",
  "https://manufaa.pages.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:5500",
  "http://127.0.0.1:5500"
];
const configuredOrigins = (process.env.APP_ORIGINS || "").split(",").map(origin => origin.trim()).filter(Boolean);
const allowedOrigins = new Set([...defaultAllowedOrigins, ...configuredOrigins]);

app.use(cors({
  origin(origin, callback) {
    // Allow non-browser requests (for example health checks) and known app origins.
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(new Error("Origin not allowed by CORS"));
  }
}));

const server = http.createServer(app);
realtime.attach(server);

const PORT = process.env.PORT || 3000;

// Products carry several photos, so this route accepts a bigger body.
// It must be registered before the general JSON parser below.
app.use("/api/products", express.json({ limit: "16mb" }), require("./routes-products"));

app.use(express.json({ limit: "20mb", verify(req, res, buffer) { req.rawBody = Buffer.from(buffer); } }));

const profiles = require("./routes-profiles");
const chat = require("./routes-chat");
const manufacturerPlans = require("./routes-manufacturer-plans");

app.use("/api/auth", require("./routes-auth"));
app.use("/api/auth/google", require("./routes-google-auth"));
app.use("/api/platform", require("./routes-platform"));
app.use("/api/manufacturer-plans", manufacturerPlans);
app.use("/api/manufacturers", profiles.manufacturers);
app.use("/api/brands", profiles.brands);
app.use("/api/saved", require("./routes-saved"));
app.use("/api/conversations", chat.chat);
app.use("/api/dashboard", chat.dashboard);

// Unknown /api routes return JSON, not an HTML page
app.use("/api", (req, res) => {
  res.status(404).json({ error: "Not found." });
});

// The website itself
app.use(express.static(path.join(__dirname, "..", "public")));

// Catch-all error handler
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large") {
    return res.status(413).json({ error: "That upload is too large. Each picture must be under 2MB." });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid request." });
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on the server." });
});

async function startServer() {
  try {
    await chat.databaseReady;
    await manufacturerPlans.databaseReady;
  } catch {
    console.error("Required database initialization or verification migration failed; MANUFA will not accept requests.");
    try {
      await db.close();
    } catch {
      console.error("Could not close the database pool after initialization failure.");
    }
    process.exitCode = 1;
    return;
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`MANUFA is running on port ${PORT}`);
  });
}

startServer();
