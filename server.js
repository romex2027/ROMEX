// ROMEX ОНЛАЙН МАГАЗИН: serwer (Express + SQLite)
require("dotenv").config();
const express = require("express"), Database = require("better-sqlite3"), bcrypt = require("bcryptjs");
const crypto = require("crypto"), path = require("path"), fs = require("fs");
let webpush = null; try { webpush = require("web-push"); } catch (e) {}

const PORT = +process.env.PORT || 3000;
const ADMIN_PW = process.env.ADMIN_PASSWORD || "";
const SECURE = process.env.COOKIE_SECURE === "1";
const DBP = process.env.DB_PATH || path.join(__dirname, "data", "romex.db");
if (ADMIN_PW.length < 8 || ADMIN_PW === "romex2026") {
  console.error("ÝALŇYŞLYK: .env faýlynda ADMIN_PASSWORD ýazyň (azyndan 8 belgi, 'romex2026' bolmaz).");
  process.exit(1);
}
const VAPID = !!(webpush && process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE);
if (VAPID) webpush.setVapidDetails("mailto:" + (process.env.VAPID_EMAIL || "admin@example.com"), process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);

fs.mkdirSync(path.dirname(DBP), { recursive: true });
const db = new Database(DBP);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS users(ph TEXT PRIMARY KEY, nm TEXT, pw TEXT, t INTEGER);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, ph TEXT, j TEXT);
CREATE INDEX IF NOT EXISTS o_ph ON orders(ph);
CREATE TABLE IF NOT EXISTS notes(i INTEGER PRIMARY KEY AUTOINCREMENT, ph TEXT, r INTEGER DEFAULT 0, j TEXT);
CREATE INDEX IF NOT EXISTS n_ph ON notes(ph);
CREATE TABLE IF NOT EXISTS sess(tok TEXT PRIMARY KEY, role TEXT, ph TEXT, t INTEGER);
CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS subs(ep TEXT PRIMARY KEY, ph TEXT, lg INTEGER, j TEXT);
`);
db.prepare("DELETE FROM sess WHERE t < ?").run(Date.now() - 30 * 864e5);

const PC = [100, 50, 0], DEF = [3.1, 3.3, 3.5];
const rates = () => { const r = db.prepare("SELECT v FROM kv WHERE k='rt'").get(); return r ? JSON.parse(r.v) : DEF; };
const gO = id => { const r = db.prepare("SELECT j FROM orders WHERE id=?").get(id); return r && JSON.parse(r.j); };
const sO = o => db.prepare("UPDATE orders SET j=? WHERE id=?").run(JSON.stringify(o), o.id);
const money = v => Math.min(1e7, Math.max(0, Math.round((+v || 0) * 100) / 100));
const cleanPh = p => { p = String(p || "").replace(/\s/g, ""); return /^\+?[0-9]{6,15}$/.test(p) ? p : ""; };

function note(ph, id, k, a) {
  db.prepare("INSERT INTO notes(ph,j) VALUES(?,?)").run(ph, JSON.stringify({ ph, id, k, a, t: Date.now() }));
  push(ph);
}
function push(ph) {
  if (!VAPID) return;
  const txt = ["Täze bildiriş", "Новое уведомление", "New notification", "Yeni bildirim"];
  for (const s of db.prepare("SELECT * FROM subs WHERE ph=?").all(ph)) {
    webpush.sendNotification(JSON.parse(s.j), JSON.stringify({ title: "ROMEX", body: txt[s.lg] || txt[0] }))
      .catch(e => { if (e.statusCode === 404 || e.statusCode === 410) db.prepare("DELETE FROM subs WHERE ep=?").run(s.ep); });
  }
}
function setSt(o, st) {
  o.st = st; o.log.push({ st, t: Date.now() });
  if (st === 1) note(o.ph, o.id, "n_acc", [o.id]);
  else if (st >= 4 && st < 9 && o.cargo != null) note(o.ph, o.id, "n_st2", [o.id, st, o.cargo, (+o.price || 0) + o.cargo]);
  else note(o.ph, o.id, "n_st", [o.id, st]);
}

// ---- sessiýa we howpsuzlyk ----
const cookies = req => Object.fromEntries((req.headers.cookie || "").split(";").map(c => c.trim().split("=")).filter(a => a[0]).map(a => [a[0], decodeURIComponent(a.slice(1).join("="))]));
function startSess(res, role, ph) {
  const tok = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT INTO sess VALUES(?,?,?,?)").run(tok, role, ph, Date.now());
  res.setHeader("Set-Cookie", `sid=${tok}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${30 * 86400}${SECURE ? "; Secure" : ""}`);
}
const hits = new Map();
function limit(req, res, next) {
  const now = Date.now(), a = (hits.get(req.ip) || []).filter(t => now - t < 6e5);
  if (a.length >= 15) return res.status(429).json({ e: "e9" });
  a.push(now); hits.set(req.ip, a); next();
}
const need = role => (req, res, next) => (req.s && (!role || req.s.role === role)) ? next() : res.status(401).json({ e: "e10" });
const sha = s => crypto.createHash("sha256").update(String(s)).digest();

const app = express();
app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use((req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "same-origin"); next(); });
app.use(express.json({ limit: "1mb" }));
app.use((req, res, next) => {
  if (req.method === "POST" && !req.is("json")) return res.status(415).json({ e: "e10" });
  const tok = cookies(req).sid; req.s = null;
  if (tok) { const s = db.prepare("SELECT * FROM sess WHERE tok=?").get(tok); if (s && Date.now() - s.t < 30 * 864e5) req.s = s; }
  next();
});
// Diňe şu faýllar sahypa hökmünde berilýär (server.js we beýleki gizlin faýllar berilmeýär)
for (const f of ["index.html", "sw.js", "manifest.json", "icon-192.png", "icon-512.png", "icon.svg"])
  app.get(f === "index.html" ? ["/", "/index.html"] : "/" + f, (req, res) => res.sendFile(path.join(__dirname, f)));

app.get("/api/config", (req, res) => res.json({ vapid: VAPID ? process.env.VAPID_PUBLIC : null }));

app.get("/api/state", (req, res) => {
  if (!req.s) return res.json({ me: null, d: { u: [], o: [], n: [], rt: rates() } });
  const a = req.s.role === "a", ph = a ? "admin" : req.s.ph;
  const o = (a ? db.prepare("SELECT j FROM orders ORDER BY id").all() : db.prepare("SELECT j FROM orders WHERE ph=? ORDER BY id").all(ph)).map(r => JSON.parse(r.j));
  const u = a ? db.prepare("SELECT ph,nm FROM users").all() : db.prepare("SELECT ph,nm FROM users WHERE ph=?").all(ph);
  const n = db.prepare("SELECT r,j FROM notes WHERE ph=? ORDER BY i DESC LIMIT 100").all(ph).map(x => ({ ...JSON.parse(x.j), r: x.r }));
  res.json({ me: { role: req.s.role, ph: a ? null : ph, nm: (u.find(x => x.ph === ph) || {}).nm }, d: { u, o, n, rt: rates() } });
});

app.post("/api/register", limit, (req, res) => {
  const ph = cleanPh(req.body.ph), nm = String(req.body.nm || "").trim().slice(0, 60), pw = String(req.body.pw || "");
  if (!ph || pw.length < 4 || pw.length > 100) return res.status(400).json({ e: "e2" });
  if (!nm) return res.status(400).json({ e: "e4" });
  if (db.prepare("SELECT 1 FROM users WHERE ph=?").get(ph)) return res.status(409).json({ e: "e3" });
  db.prepare("INSERT INTO users VALUES(?,?,?,?)").run(ph, nm, bcrypt.hashSync(pw, 10), Date.now());
  startSess(res, "c", ph); res.json({ ok: 1 });
});
app.post("/api/login", limit, (req, res) => {
  const ph = cleanPh(req.body.ph), u = ph && db.prepare("SELECT * FROM users WHERE ph=?").get(ph);
  if (!u || !bcrypt.compareSync(String(req.body.pw || ""), u.pw)) return res.status(401).json({ e: "e5" });
  startSess(res, "c", ph); res.json({ ok: 1 });
});
app.post("/api/admin", limit, (req, res) => {
  if (!crypto.timingSafeEqual(sha(req.body.pw || ""), sha(ADMIN_PW))) return res.status(401).json({ e: "e1" });
  startSess(res, "a", null); res.json({ ok: 1 });
});
app.post("/api/logout", (req, res) => {
  if (req.s) db.prepare("DELETE FROM sess WHERE tok=?").run(req.s.tok);
  res.setHeader("Set-Cookie", "sid=; HttpOnly; Path=/; Max-Age=0"); res.json({ ok: 1 });
});
app.post("/api/read", need(), (req, res) => {
  db.prepare("UPDATE notes SET r=1 WHERE ph=?").run(req.s.role === "a" ? "admin" : req.s.ph); res.json({ ok: 1 });
});
app.post("/api/push", need(), (req, res) => {
  const s = req.body.sub;
  if (!VAPID || !s || typeof s.endpoint !== "string" || !s.endpoint.startsWith("https://")) return res.status(400).json({ e: "e10" });
  db.prepare("INSERT OR REPLACE INTO subs VALUES(?,?,?,?)").run(s.endpoint, req.s.role === "a" ? "admin" : req.s.ph, [0, 1, 2, 3].includes(req.body.lg) ? req.body.lg : 0, JSON.stringify(s));
  res.json({ ok: 1 });
});

// ---- müşderi ----
app.post("/api/order", need("c"), (req, res) => {
  const b = req.body, y = +b.yu, q = Math.floor(+b.qty) || 1, pl = [0, 1, 2].includes(b.pl) ? b.pl : 0, pm = b.pm === 1 ? 1 : 0;
  const img = String(b.img || ""), lk = String(b.lk || "").slice(0, 500);
  if (!(y > 0 && y < 1e6) || q < 1 || q > 1000) return res.status(400).json({ e: "e7" });
  if (img.length > 400000 || (img && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(img)) || (!img && !lk)) return res.status(400).json({ e: "e6" });
  const rate = rates()[pl], yt = Math.round(y * q * 100) / 100, price = Math.round(yt * rate * 100) / 100;
  const u = db.prepare("SELECT nm FROM users WHERE ph=?").get(req.s.ph);
  const id = db.transaction(() => {
    const id = Math.max(1000, db.prepare("SELECT MAX(id) m FROM orders").get().m || 0) + 1;
    const o = { id, ph: req.s.ph, img, lk, qty: q, op: String(b.op || "").slice(0, 100), ns: String(b.ns || "").slice(0, 500), t: Date.now(), st: 0, log: [], yuan: y, yt, rate, pl, pm, pct: PC[pl], price, pre: Math.round(price * PC[pl]) / 100, cargo: null, paid: false };
    db.prepare("INSERT INTO orders VALUES(?,?,?)").run(id, o.ph, JSON.stringify(o));
    note("admin", id, "n_new", [id, u.nm + " · " + o.ph, yt, price, pl]);
    note(o.ph, id, "n_snt", [id]);
    return id;
  })();
  res.json({ id });
});

// ýatyrmak: müşderi diňe 8-nji statusda (welaýata gelende), admin hem şol ädimde
app.post("/api/cancel", need(), (req, res) => {
  const o = gO(+req.body.id), a = req.s.role === "a";
  if (!o || o.cx || o.st !== 8 || (!a && o.ph !== req.s.ph)) return res.status(400).json({ e: "e10" });
  const r = +req.body.r, x = String(req.body.x || "").trim().slice(0, 300);
  if (!(r >= 0 && r <= 4) || (r === 4 && !x)) return res.status(400).json({ e: "e8" });
  o.cx = { r, x, by: a ? "a" : "c", t: Date.now() }; sO(o);
  if (a) note(o.ph, o.id, "n_cx", [o.id, r, x]); else note("admin", o.id, "n_cxc", [o.id, r, x]);
  res.json({ ok: 1 });
});

// ---- admin ----
app.post("/api/accept", need("a"), (req, res) => {
  const o = gO(+req.body.id);
  if (!o || o.st !== 0) return res.status(400).json({ e: "e10" });
  o.pre = money(req.body.pre); o.paid = !!req.body.paid; setSt(o, 1); sO(o); res.json({ ok: 1 });
});
app.post("/api/save", need("a"), (req, res) => {
  const b = req.body, o = gO(+b.id);
  if (!o) return res.status(400).json({ e: "e10" });
  if (b.pre != null && b.pre !== "") o.pre = money(b.pre);
  if (b.cargo != null && b.cargo !== "" && o.st >= 4 && +b.cargo >= 0 && money(b.cargo) !== o.cargo) {
    o.cargo = money(b.cargo); note(o.ph, o.id, "n_cg", [o.id, o.cargo, (+o.price || 0) + o.cargo]);
  }
  if (b.paid != null) { const p = !!b.paid; if (p && !o.paid) note(o.ph, o.id, "n_pd", [o.id]); o.paid = p; }
  const st = +b.st; if (st >= 1 && st <= 9 && o.st > 0 && st !== o.st) setSt(o, st);
  sO(o); res.json({ ok: 1 });
});
app.post("/api/step", need("a"), (req, res) => {
  const o = gO(+req.body.id);
  if (!o || o.cx || o.st < 1 || o.st >= 9) return res.status(400).json({ e: "e10" });
  setSt(o, o.st + 1); sO(o); res.json({ ok: 1 });
});
app.post("/api/bulk", need("a"), (req, res) => {
  const st = +req.body.st, ids = Array.isArray(req.body.ids) ? req.body.ids.slice(0, 200) : [];
  if (!(st >= 1 && st <= 9)) return res.status(400).json({ e: "e10" });
  db.transaction(() => { for (const id of ids) { const o = gO(+id); if (o && o.st > 0 && o.st !== st) { setSt(o, st); sO(o); } } })();
  res.json({ ok: 1 });
});
app.post("/api/rates", need("a"), (req, res) => {
  const rt = Array.isArray(req.body.rt) ? req.body.rt.map(Number) : [];
  if (rt.length !== 3 || rt.some(x => !(x > 0.1 && x < 100))) return res.status(400).json({ e: "e10" });
  db.prepare("INSERT OR REPLACE INTO kv VALUES('rt',?)").run(JSON.stringify(rt)); res.json({ ok: 1 });
});

app.use("/api", (req, res) => res.status(404).json({ e: "e10" }));
app.use((err, req, res, next) => { console.error(err); res.status(400).json({ e: "e10" }); });
app.listen(PORT, () => console.log("ROMEX işleýär: http://localhost:" + PORT));
