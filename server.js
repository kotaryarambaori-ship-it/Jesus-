const express = require("express");
const path = require("path");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { Pool } = require("pg");

const required = ["DATABASE_URL", "ADMIN_EMAIL", "ADMIN_PASSWORD", "JWT_SECRET"];
for (const key of required) if (!process.env[key]) {
  console.error("Missing required environment variable:", key);
  process.exit(1);
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters.");
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT || 10000);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL.includes("render.com") || process.env.PGSSL === "true"
    ? { rejectUnauthorized: false } : undefined,
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

app.disable("x-powered-by");
// Render runs behind a trusted reverse proxy; required for secure client IP handling.
app.set("trust proxy", 1);
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" }, contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.use("/api/auth/login", rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
app.use((req, res, next) => {
  if (/^\/(server\.js|package(-lock)?\.json|database-schema\.sql|README\.md|\.env\.example)$/i.test(req.path)) return res.sendStatus(404);
  next();
});
app.use(express.static(path.join(__dirname), { index: "index.html", dotfiles: "deny" }));

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS enquiries (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(120) NOT NULL,
      email VARCHAR(254),
      message TEXT NOT NULL CHECK (char_length(message) <= 5000),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS portfolio_media (
      id UUID PRIMARY KEY,
      filename TEXT NOT NULL,
      mime_type VARCHAR(120) NOT NULL,
      media_kind VARCHAR(20) NOT NULL CHECK (media_kind IN ('image','video','profile')),
      data BYTEA NOT NULL,
      size_bytes INTEGER NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS projects (
      id BIGSERIAL PRIMARY KEY,
      title VARCHAR(120) NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      link TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS portfolio_media_created_idx ON portfolio_media(created_at DESC);
    CREATE INDEX IF NOT EXISTS enquiries_created_idx ON enquiries(created_at DESC);
  `);
  const { rows } = await pool.query("SELECT COUNT(*)::int AS count FROM projects");
  if (rows[0].count === 0) {
    await pool.query(
      "INSERT INTO projects(title,description) VALUES ($1,$2),($3,$4),($5,$6)",
      ["Kisan-Sathi","Farmer-focused web application project showcase.","Udhari-Khata","Digital credit and record-keeping application showcase.","Tact","Website project showcase."]
    );
  }
}

function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.email !== process.env.ADMIN_EMAIL.toLowerCase()) throw new Error("Invalid user");
    req.admin = payload;
    next();
  } catch {
    res.status(401).json({ error: "Admin login required." });
  }
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 8 },
  fileFilter: (req, file, cb) => {
    const ok = /^(image\/(jpeg|png|gif|webp)|video\/(mp4|webm|quicktime|3gpp|3gpp2|x-matroska))$/.test(file.mimetype);
    cb(ok ? null : new Error("Allowed formats: JPG, PNG, GIF, WEBP, MP4, WEBM, MOV and 3GP. Maximum 50 MB per file."), ok);
  }
});

app.get("/api/health", async (req, res) => {
  try { await pool.query("SELECT 1"); res.json({ ok: true, database: "connected" }); }
  catch (e) { res.status(503).json({ ok: false, error: "Database unavailable" }); }
});

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  if (email !== process.env.ADMIN_EMAIL.toLowerCase()) return res.status(401).json({ error: "Invalid email or password." });
  const hash = process.env.ADMIN_PASSWORD_HASH;
  const valid = hash ? await bcrypt.compare(password, hash) : password === process.env.ADMIN_PASSWORD;
  if (!valid) return res.status(401).json({ error: "Invalid email or password." });
  const token = jwt.sign({ email }, process.env.JWT_SECRET, { expiresIn: "12h" });
  res.json({ token, email, expiresIn: 43200 });
});

app.get("/api/auth/me", requireAdmin, (req, res) => res.json({ email: req.admin.email }));

app.post("/api/enquiries", async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim();
  const message = String(req.body.message || "").trim();
  if (!name || name.length > 120 || !message || message.length > 5000 || email.length > 254)
    return res.status(400).json({ error: "Please enter a valid name, email and message." });
  const { rows } = await pool.query(
    "INSERT INTO enquiries(customer_name,email,message) VALUES($1,$2,$3) RETURNING id,created_at",
    [name, email || null, message]
  );
  res.status(201).json({ ok: true, enquiry: rows[0] });
});


app.get("/api/admin/overview", requireAdmin, async (req, res) => {
  const [projects, media, enquiries, health] = await Promise.all([
    pool.query("SELECT COUNT(*)::int AS count FROM projects"),
    pool.query("SELECT COUNT(*)::int AS count FROM portfolio_media WHERE media_kind <> 'profile'"),
    pool.query("SELECT COUNT(*)::int AS count FROM enquiries"),
    pool.query("SELECT 1")
  ]);
  res.set("Cache-Control", "no-store");
  res.json({ projects: projects.rows[0].count, media: media.rows[0].count, enquiries: enquiries.rows[0].count, database: health.rows.length ? "connected" : "unknown" });
});

app.get("/api/enquiries", requireAdmin, async (req, res) => {
  const { rows } = await pool.query("SELECT id,customer_name AS name,email,message,created_at FROM enquiries ORDER BY created_at DESC LIMIT 200");
  res.json(rows);
});
app.delete("/api/enquiries/:id", requireAdmin, async (req, res) => {
  await pool.query("DELETE FROM enquiries WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

app.get("/api/projects", async (req, res) => {
  const { rows } = await pool.query("SELECT id,title,description,link,created_at FROM projects ORDER BY id DESC");
  res.json(rows);
});
app.post("/api/projects", requireAdmin, async (req, res) => {
  const title = String(req.body.title || "").trim();
  const description = String(req.body.description || "").trim();
  const link = String(req.body.link || "").trim();
  if (!title || title.length > 120 || description.length > 2000 || link.length > 500)
    return res.status(400).json({ error: "Please enter a valid project title, description and link." });
  const { rows } = await pool.query("INSERT INTO projects(title,description,link) VALUES($1,$2,$3) RETURNING *", [title,description,link]);
  res.status(201).json(rows[0]);
});
app.put("/api/projects/:id", requireAdmin, async (req, res) => {
  const title = String(req.body.title || "").trim();
  const description = String(req.body.description || "").trim();
  const link = String(req.body.link || "").trim();
  if (!title || title.length > 120 || description.length > 2000 || link.length > 500)
    return res.status(400).json({ error: "Please enter valid project details." });
  const { rows } = await pool.query("UPDATE projects SET title=$1,description=$2,link=$3,updated_at=NOW() WHERE id=$4 RETURNING *", [title,description,link,req.params.id]);
  if (!rows.length) return res.status(404).json({ error: "Project not found." });
  res.json(rows[0]);
});
app.delete("/api/projects/:id", requireAdmin, async (req, res) => {
  await pool.query("DELETE FROM projects WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

app.get("/api/media", async (req, res) => {
  const { rows } = await pool.query("SELECT id,filename,mime_type,media_kind,size_bytes,created_at FROM portfolio_media WHERE media_kind <> 'profile' ORDER BY created_at DESC LIMIT 100");
  res.json(rows);
});
app.get("/api/profile", async (req, res) => {
  const { rows } = await pool.query("SELECT id FROM portfolio_media WHERE media_kind='profile' ORDER BY created_at DESC LIMIT 1");
  res.json({ url: rows.length ? "/api/media/" + rows[0].id + "/file" : null });
});
app.get("/api/media/:id/file", async (req, res) => {
  const { rows } = await pool.query("SELECT filename,mime_type,data FROM portfolio_media WHERE id=$1", [req.params.id]);
  if (!rows.length) return res.status(404).end();
  res.set("Content-Type", rows[0].mime_type);
  res.set("Cache-Control", "public, max-age=3600");
  res.set("X-Content-Type-Options", "nosniff");
  res.send(rows[0].data);
});
app.post("/api/media", requireAdmin, upload.array("files", 8), async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ error: "Choose at least one file." });
  const kind = req.body.kind === "profile" ? "profile" : null;
  const saved = [];
  for (const file of files) {
    const mediaKind = kind || (file.mimetype.startsWith("video/") ? "video" : "image");
    const id = crypto.randomUUID();
    await pool.query(
      "INSERT INTO portfolio_media(id,filename,mime_type,media_kind,data,size_bytes) VALUES($1,$2,$3,$4,$5,$6)",
      [id, file.originalname.slice(0,255), file.mimetype, mediaKind, file.buffer, file.size]
    );
    saved.push({ id, filename: file.originalname, media_kind: mediaKind, url: "/api/media/" + id + "/file" });
  }
  res.status(201).json({ ok: true, files: saved });
});
app.delete("/api/media/:id", requireAdmin, async (req, res) => {
  await pool.query("DELETE FROM portfolio_media WHERE id=$1", [req.params.id]);
  res.json({ ok: true });
});

app.use((err, req, res, next) => {
  console.error(err.message);
  const status = err instanceof multer.MulterError ? 400 : 400;
  res.status(status).json({ error: err.message || "Request failed." });
});
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "index.html")));

initDb().then(() => {
  app.listen(port, "0.0.0.0", () => console.log("Portfolio server listening on", port));
}).catch(err => {
  console.error("Database initialization failed:", err);
  process.exit(1);
});
