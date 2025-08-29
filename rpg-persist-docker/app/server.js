// server.js — Express + SQLite (better-sqlite3) + JWT auth + static front
const path = require("path");
const fs = require("fs");
const express = require("express");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const PORT = process.env.PORT || 8080;
const JWT_SECRET = process.env.JWT_SECRET || "dev-secret-change-me";
const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "game.sqlite");

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(DB_PATH);

// Init schema
db.exec(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS saves (
  user_id INTEGER PRIMARY KEY,
  state_json TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
`);

const app = express();
app.use(express.json({ limit: "1mb" }));

// Static
app.use(express.static(path.join(__dirname, "public")));

// --- Auth helpers ---
function signToken(user){
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: "30d" });
}
function authMiddleware(req, res, next){
  const hdr = req.headers.authorization || "";
  const token = hdr.startsWith("Bearer ") ? hdr.slice(7) : null;
  if(!token) return res.status(401).json({ message: "Non authentifié" });
  try{
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: payload.sub, email: payload.email };
    next();
  }catch(_){
    return res.status(401).json({ message: "Jeton invalide ou expiré" });
  }
}

// --- Auth routes ---
app.post("/api/auth/register", (req, res)=>{
  const { email, password } = req.body || {};
  if(!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return res.status(400).json({ message: "Email invalide" });
  if(!password || password.length < 6) return res.status(400).json({ message: "Mot de passe trop court (min 6)" });
  try{
    const hash = bcrypt.hashSync(password, 10);
    const stmt = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)");
    const info = stmt.run(email.toLowerCase(), hash);
    const user = { id: info.lastInsertRowid, email: email.toLowerCase() };
    const token = signToken(user);
    res.json({ token, email: user.email });
  }catch(err){
    if(String(err).includes("UNIQUE")) return res.status(409).json({ message: "Cet email est déjà utilisé" });
    console.error(err);
    res.status(500).json({ message: "Erreur serveur" });
  }
});

app.post("/api/auth/login", (req, res)=>{
  const { email, password } = req.body || {};
  if(!email || !password) return res.status(400).json({ message: "Email et mot de passe requis" });
  const row = db.prepare("SELECT id, email, password_hash FROM users WHERE email = ?").get(email.toLowerCase());
  if(!row) return res.status(401).json({ message: "Identifiants invalides" });
  const ok = bcrypt.compareSync(password, row.password_hash);
  if(!ok) return res.status(401).json({ message: "Identifiants invalides" });
  const token = signToken({ id: row.id, email: row.email });
  res.json({ token, email: row.email });
});

app.get("/api/auth/me", authMiddleware, (req, res)=>{
  res.json({ id: req.user.id, email: req.user.email });
});

// --- Game persistence ---
app.get("/api/game/load", authMiddleware, (req, res)=>{
  const row = db.prepare("SELECT state_json FROM saves WHERE user_id = ?").get(req.user.id);
  if(!row) return res.json({ state: null });
  try{
    const state = JSON.parse(row.state_json);
    res.json({ state, updated_at: null });
  }catch(_){
    res.json({ state: null });
  }
});

app.post("/api/game/save", authMiddleware, (req, res)=>{
  const { state } = req.body || {};
  if(!state || typeof state !== "object") return res.status(400).json({ message: "State requis" });
  const payload = JSON.stringify(state);
  const stmt = db.prepare(`INSERT INTO saves (user_id, state_json, updated_at) VALUES (?, ?, datetime('now'))
                           ON CONFLICT(user_id) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at`);
  stmt.run(req.user.id, payload);
  res.json({ ok: true });
});

// Fallback to index.html for SPA-ish behavior
app.get("*", (req, res)=>{
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, ()=>{
  console.log("RPG server listening on http://localhost:"+PORT);
});
