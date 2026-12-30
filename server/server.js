"use strict";
// ROMEX serweri. Daşarky bukja (npm) gerek däl: diňe Node.js 20+.
// Işletmek: node server.js   (sazlamalar aşakda, gurşaw üýtgeýänleri bilen)
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const core = require("./core");
const sms = require("./sms"), mail = require("./mail"), push = require("./push"), store = require("./store");

const ROOT = __dirname;
const PORT = +process.env.PORT || 8080;
const HOST = process.env.HOST || "127.0.0.1"; // nginx yzynda işleýär; göni açmak üçin 0.0.0.0
const DATA = path.resolve(process.env.ROMEX_DATA || path.join(ROOT, "data"));
const PUB = path.join(ROOT, "public");
const SECURE = process.env.ROMEX_SECURE === "1"; // HTTPS bolanda 1: cookie diňe HTTPS arkaly gider
const TRUST_PROXY = process.env.TRUST_PROXY === "1"; // nginx yzynda bolsa 1 (hakyky IP üçin)
const CF_PROXY = process.env.TRUST_PROXY === "cf"; // Render ýaly Cloudflare yzynda: hakyky IP cf-connecting-ip başlygynda
const MAX_BODY = 16 * 1024 * 1024;
const ADMIN_TTL = 24 * 3600e3, USER_TTL = 180 * 24 * 3600e3;

const DB = path.join(DATA, "db.json"), UP = path.join(DATA, "u"), BK = path.join(DATA, "backup"), ADM = path.join(DATA, "admin.json");
for (const d of [DATA, UP, BK]) fs.mkdirSync(d, { recursive: true });
const SC = store.conf(process.env); // Supabase goýlan bolsa, maglumat şol ýerde saklanýar, disk diňe wagtlaýyn
const ST = SC && store.create(SC, () => { console.error("Täze serwer açyldy, bu köne serwer ýapylýar"); setTimeout(() => process.exit(1), 300); });

// ---------- ýatda saklamak ----------
let SS = {}; // sessiýalar: tokeniň sha256 → {role, ph, t, la}
let lastGood = "{}";
function load(remote) {
  let j = { data: {}, ss: {} };
  if (remote) j = JSON.parse(remote);
  else if (fs.existsSync(DB)) j = JSON.parse(fs.readFileSync(DB, "utf8"));
  core.setState(j.data || {});
  SS = j.ss || {}; PS = j.ps || [];
  externalize(core.getState());
  save(true);
}
function save(force) {
  const st = core.getState();
  const txt = JSON.stringify({ v: 1, saved: Date.now(), data: st, ss: SS, ps: PS });
  if (!force && txt === lastGood) return;
  const tmp = DB + ".tmp";
  const fd = fs.openSync(tmp, "w");
  fs.writeSync(fd, txt);
  fs.fsyncSync(fd);
  fs.closeSync(fd);
  fs.renameSync(tmp, DB);
  lastGood = txt;
  if (ST) ST.mark(txt);
}
function rollback() { // ýalňyşlykda ýarym üýtgedilen maglumaty yzyna gaýtar
  const j = JSON.parse(lastGood);
  core.setState(j.data || {});
  SS = j.ss || {}; PS = j.ps || [];
  core.takeDirty();
}
function backup() {
  try {
    if (!fs.existsSync(DB)) return;
    const d = new Date().toISOString().slice(0, 10);
    const f = path.join(BK, "db-" + d + ".json");
    if (!fs.existsSync(f)) fs.copyFileSync(DB, f);
    const L = fs.readdirSync(BK).filter(x => /^db-\d{4}-\d\d-\d\d\.json$/.test(x)).sort();
    while (L.length > 30) fs.unlinkSync(path.join(BK, L.shift()));
  } catch (e) { console.error("backup", e); }
}

// ---------- suratlar: data:image → data/u/<hash>.<ext> ----------
const EXT = { jpeg: "jpg", png: "png", webp: "webp", gif: "gif" };
function externalize(o) {
  if (!o || typeof o !== "object") return;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === "string") {
      if (v.length > 64 && v.startsWith("data:image/")) {
        const m = /^data:image\/(jpeg|png|webp|gif);base64,([A-Za-z0-9+/=\s]+)$/.exec(v);
        if (!m) { o[k] = ""; continue; }
        const buf = Buffer.from(m[2], "base64");
        const name = crypto.createHash("sha256").update(buf).digest("hex").slice(0, 32) + "." + EXT[m[1]];
        const f = path.join(UP, name);
        if (!fs.existsSync(f)) fs.writeFileSync(f, buf);
        if (ST) ST.image(name, buf);
        o[k] = "/u/" + name;
      }
    } else if (v && typeof v === "object") externalize(v);
  }
}

// ---------- admin paroly ----------
// Terminal bolmadyk ýerde (Render) parol gizlin sazlamadan alynýar: ýatda diňe hash galýar
let ADMH = "";
{ const p = String(process.env.ROMEX_ADMIN_PASSWORD || "").trim(); delete process.env.ROMEX_ADMIN_PASSWORD;
  if (p && p.length < 10) console.warn("ÜNS: ROMEX_ADMIN_PASSWORD gaty gysga (iň az 10 simwol), kabul edilmedi"); else if (p) ADMH = core.hashPw(p); }
function adminOk(pw) {
  let h = ADMH || process.env.ROMEX_ADMIN_HASH || "";
  if (!h && fs.existsSync(ADM)) { try { h = JSON.parse(fs.readFileSync(ADM, "utf8")).h || ""; } catch (e) {} }
  if (!h) return false;
  return core.verifyHash(h, pw);
}

// ---------- sessiýalar ----------
const tokH = t => crypto.createHash("sha256").update(t).digest("hex");
function getCookie(req, name) {
  const c = req.headers.cookie || "";
  for (const p of c.split(";")) { const i = p.indexOf("="); if (i > 0 && p.slice(0, i).trim() === name) return p.slice(i + 1).trim(); }
  return null;
}
function cookieStr(v, maxAge) {
  return "rs=" + v + "; Path=/; HttpOnly; SameSite=Lax" + (SECURE ? "; Secure" : "") + "; Max-Age=" + maxAge;
}
function sessOf(req) {
  const t = getCookie(req, "rs");
  if (!t || !/^[a-f0-9]{64}$/.test(t)) return null;
  const h = tokH(t), s = SS[h];
  if (!s) return null;
  const ttl = s.role === "a" ? ADMIN_TTL : USER_TTL;
  if (Date.now() - (s.role === "a" ? s.t : (s.la || s.t)) > ttl) { delete SS[h]; return null; }
  if (s.role === "c" && !core.getState().u.some(u => u.ph === s.ph)) { delete SS[h]; return null; }
  return { h, s };
}
function cleanSessions() {
  const now = Date.now();
  for (const [h, s] of Object.entries(SS)) if (now - (s.role === "a" ? s.t : (s.la || s.t)) > (s.role === "a" ? ADMIN_TTL : USER_TTL)) delete SS[h];
}

// ---------- SMS kody (sms.json bar bolsa) ----------
const SMSP = new Set(["otpsend", "otpre", "rpsend", "rpchk", "rpset", "phsend"]);
const SMSC = sms.readConf(DATA), OTP = SMSC && sms.create(SMSC);
const MAILC = mail.readConf(DATA), MOTP = MAILC && sms.create(MAILC, mail.deliver, mail.KIND); // email kody (mail.json bar bolsa)
const otpOf = tk => (typeof tk === "string" && tk[0] === "m" ? MOTP : OTP) || no_("eO2");
const no_ = c => { throw Object.assign(new Error(c), { code: c }); };

// ---------- telefona bildiriş (push) ----------
// Ýazgylar sessiýalaryň ýanynda (PS) saklanýar: {e,k,a: brauzeriň salgysy we açary, h: sessiýa, role, ph, lg}
let PS = [];
let VK = ST ? null : push.keys(DATA);
const psDrop = f => { const n = PS.length; PS = PS.filter(x => !f(x)); if (PS.length !== n) core.markDirty(); };
// Admin sessiýasy 1 günden gutarsa-da täze sargyt bildirişi gelýär; müşderide diňe giren wagty.
const psOf = ph => PS.filter(x => ph === "admin" ? x.role === "a" : x.role === "c" && x.ph === ph && SS[x.h]);
function psSend(x, msg, n) {
  push.one(VK, x, msg).then(r => {
    if (r === "gone") { psDrop(y => y.e === x.e); if (core.takeDirty()) save(); }
    else if (r === "again" && n < 3) setTimeout(() => { if (PS.includes(x)) psSend(x, msg, n + 1); }, [20e3, 120e3, 600e3][n]).unref();
  }).catch(e => console.error("push", e));
}
function notify(ph, mk) { for (const x of psOf(ph)) try { const m = mk(x.lg); if (m && m.b) psSend(x, m, 0); } catch (e) { console.error("push", e); } }
// Amaldan soň: täze döredilen bildirişleri we çat hatlaryny telefonlara iber
function pushNew(p, who, n0, m0) {
  const st = core.getState(), d = st.n.length - n0;
  if (d > 0 && p !== "delme") for (const n of st.n.slice(0, d).reverse()) {
    if (n.ph === who) continue; // öz eden işi barada özüne bildiriş ibermeýär
    const o = st.o.find(o => o.id === n.id), adm = n.ph === "admin", pay = n.k === "n_wt" || n.k === "n_op";
    notify(n.ph, l => ({ t: "ROMEX", b: push.text(l, n, o), g: (pay ? "w" : "o") + (n.id || n.k.replace(/\W/g, "")), u: adm && pay ? "nw" : o ? "n" + o.id : "nn" }));
  }
  if (["csend", "preq", "ppr"].includes(p)) {
    const m = (st.m || [])[(st.m || []).length - 1];
    if (m && m.i > m0) { const c = m.fr === "c", u = st.u.find(u => u.ph === m.ph) || {};
      notify(c ? "admin" : m.ph, l => ({ t: c ? u.nm || "ROMEX" : "ROMEX", b: m.pq ? push.t(l, "pqT") : m.tx ? m.tx.slice(0, 160) : push.t(l, m.pa ? "pushA" : "pushI"), g: "c" + (c ? crypto.createHash("sha256").update(m.ph).digest("hex").slice(0, 16) : ""), u: "nc" })); }
  }
}

// ---------- synanyşyk çägi (parol saýlamaga garşy) ----------
const RL = new Map();
// Bir jübi operatorynyň köp müşderisi bir IP-den gelip biler, şonuň üçin IP çägi giň, hasap çägi (ACC) dar
const ACC = { login: [10, 15], forgot: [5, 60] };
const LIMITED = { login: [120, 15], admin: [5, 15], register: [60, 60], forgot: [40, 60], chpw: [10, 15], delme: [5, 15], resetpw: [30, 15], errlog: [30, 15], otpsend: [20, 60], otpre: [20, 60], rpsend: [20, 60], rpchk: [40, 60], rpset: [20, 60], phsend: [20, 60], phset: [40, 60], regem: [40, 60], order: [300, 60], buy: [300, 60], preq: [200, 60], csend: [1000, 10], opay: [300, 60], wtop: [200, 60], imgs: [300, 10], push: [300, 60], visit: [1500, 60] };
if (OTP || MOTP) LIMITED.register = [120, 60]; // ýalňyş ýazylan kodlar hem şu ýere düşýär, hasap açmagy SMS çäkleri goraýar
function limited(ip, p, L = LIMITED[p]) {
  if (!L) return false;
  const k = p + "|" + ip, now = Date.now(), win = L[1] * 60e3;
  let r = RL.get(k);
  if (!r || now > r.r) { r = { c: 0, r: now + win }; RL.set(k, r); }
  r.c++;
  return r.c > L[0];
}
setInterval(() => { const n = Date.now(); for (const [k, r] of RL) if (n > r.r) RL.delete(k); }, 10 * 60e3).unref();

// ---------- HTTP ----------
const SEC_H = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "SAMEORIGIN",
  "Permissions-Policy": "geolocation=(), microphone=()"
};
if (process.env.ROMEX_NOINDEX === "1") SEC_H["X-Robots-Tag"] = "noindex, nofollow"; // synag döwri: Google gözleginde çykmasyn
function send(res, code, body, h) {
  res.writeHead(code, Object.assign({}, SEC_H, h || {}));
  res.end(body);
}
function json(res, code, obj, h) {
  const txt = JSON.stringify(obj), H = Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, h || {});
  if (txt.length < 1400 || !/\bgzip\b/.test(res.ae || "")) return send(res, code, txt, H);
  zlib.gzip(txt, { level: 5 }, (e, z) => e ? send(res, code, txt, H) : send(res, code, z, Object.assign(H, { "Content-Encoding": "gzip", "Vary": "Accept-Encoding" })));
}
// nginx hakyky salgyny sanawyň SOŇUNA goşýar; başyndakyny müşderiniň özi ýazyp bilýär
const RQ = new Map(); // soňky ýerine ýetirilen soraglar (gaýtalanma goragy, 1 sagat)
setInterval(() => { const n = Date.now() - 3600e3; for (const [k, r] of RQ) if (r.t < n) RQ.delete(k); }, 5 * 60e3).unref();
const ipOf = req => (CF_PROXY && String(req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || "").split(",")[0].trim()) || (TRUST_PROXY && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress || "?";

function readBody(req) {
  return new Promise((ok, no) => {
    const ch = []; let n = 0;
    req.on("data", c => { n += c.length; if (n > MAX_BODY) { no(Object.assign(new Error("big"), { code: "e13", http: 413 })); req.destroy(); } else ch.push(c); });
    req.on("end", () => ok(Buffer.concat(ch).toString("utf8")));
    req.on("error", no);
  });
}

async function onApi(req, res, p) {
  if (req.method !== "POST") return json(res, 405, { err: "e10" });
  // CSRF goragy: diňe öz sahypamyz bu başlygy goýup bilýär
  if (req.headers["x-r"] !== "1") return json(res, 403, { err: "e10" });
  if (!/^[a-z0-9]{2,12}$/i.test(p)) return json(res, 404, { err: "e10" });
  const ip = ipOf(req);
  if (limited(ip, p)) return json(res, 429, { err: "eRl" });
  let b = {};
  try { const raw = await readBody(req); b = raw ? JSON.parse(raw) : {}; }
  catch (e) { return json(res, e.http || 400, { err: e.code || "e10" }); }

  if (ACC[p]) { // bir hasaba garşy synanyşyklar (iki açar: şu IP-den we umumy, umumysy 5 esse giň)
    const who = String(b.em || b.ph || "").toLowerCase().replace(/[^a-z0-9@._%+-]/g, "").replace(/^\+/, "").slice(0, 120);
    if (limited(ip, p + "|" + who, ACC[p]) || limited("*", p + "|" + who, [ACC[p][0] * 5, ACC[p][1]])) return json(res, 429, { err: "eRl" });
  }

  // telefonsyz (diňe email) hasap SMS sorap bilmeýär, şonuň üçin aýratyn, berk çäk
  const hasPh = !!String(b.ph || "").trim(), mailReg = p === "register" && !MOTP && !b.tk && !!b.em && !hasPh;
  // registrasiýa kod bilen: email ýazylan bolsa emaile, ýogsam telefona
  const regOtp = p === "register" && !mailReg && (!!b.tk || (MOTP && b.em) || OTP);
  if (mailReg && limited(ip, "regem")) return json(res, 429, { err: "eRl" });

  const cur = sessOf(req);
  let setC = null;
  const ctx = {
    s: cur ? { role: cur.s.role, ph: cur.s.ph } : null,
    adminOk,
    otpOn: !!OTP,
    oteOn: !!MOTP,
    login(o) {
      if (cur) { delete SS[cur.h]; psDrop(x => x.h === cur.h); }
      const t = crypto.randomBytes(32).toString("hex");
      SS[tokH(t)] = { role: o.role, ph: o.ph || null, t: Date.now(), la: Date.now() };
      setC = cookieStr(t, Math.floor((o.role === "a" ? ADMIN_TTL : USER_TTL) / 1000));
      core.markDirty();
    },
    logout() { if (cur) { delete SS[cur.h]; psDrop(x => x.h === cur.h); } setC = cookieStr("", 0); core.markDirty(); },
    logoutAll(ph) { for (const [h, s] of Object.entries(SS)) if (s.ph === ph) delete SS[h]; if (cur && cur.s.ph === ph) setC = cookieStr("", 0); core.markDirty(); },
    rebind(a, z) { for (const s of Object.values(SS)) if (s.ph === a) s.ph = z; for (const x of PS) if (x.ph === a) x.ph = z; core.markDirty(); },
    logoutOthers(ph) { for (const [h, s] of Object.entries(SS)) if (s.ph === ph && (!cur || h !== cur.h)) delete SS[h]; core.markDirty(); }
  };
  if (cur && cur.s.role === "c" && Date.now() - (cur.s.la || 0) > 3600e3) { cur.s.la = Date.now(); core.markDirty(); }

  let out, n0 = 0, m0 = 0, wr = false;
  try {
    if (SMSP.has(p) || regOtp || (p === "phset" && OTP)) {
      const no = no_;
      if (!OTP && !MOTP) no("eO4");
      if (p === "otpsend") {
        const d = core.handle("register", Object.assign({}, b, { dry: 1 }), ctx); // ilki hemme zady barla, SMS-i soň iber
        const byMail = MOTP && b.em;
        if (!byMail && !(OTP && hasPh)) no("eO4");
        // email tassyklananda telefon SMS bilen aýratyn tassyklanýar, şonuň üçin SMS ýanyk bolsa ony bu ýerde ýazmaýarys
        return json(res, 200, await (byMail ? MOTP : OTP).start("r", byMail ? b.em : d.ph, b.lg, { b: { ph: byMail && OTP ? "" : b.ph, nm: b.nm, em: b.em, ms: b.ms, pv: b.pv, gd: b.gd, pw: "****" }, pwh: core.hashPw(String(b.pw)) }));
      }
      if (p === "phsend") {
        if (!OTP) no("eO4");
        const d = core.handle("phset", { ph: b.ph, dry: 1 }, ctx);
        return json(res, 200, await OTP.start("b", d.ph, b.lg, { own: ctx.s.ph }));
      }
      if (p === "phset") {
        if (!cur || cur.s.role !== "c") no("e10");
        const t = OTP.check("b", b.tk, b.otc);
        if (t.data.own !== cur.s.ph) no("eO2");
        b = { ph: t.ph };
      }
      if (p === "otpre") return json(res, 200, await otpOf(b.tk).again(b.tk, b.lg));
      if (p === "rpsend") {
        if (b.em) {
          if (!MOTP) no("eO4");
          const em = mail.norm(b.em);
          if (!mail.KIND.ok(em)) no("eEm");
          if (!core.getState().u.some(u => u.em === em)) no("eM7");
          return json(res, 200, await MOTP.start("p", em, b.lg));
        }
        if (!OTP) no("eO4");
        const n = sms.digits(b.ph), u = n && core.getState().u.find(u => sms.digits(u.ph) === n);
        if (!u) no("eO7");
        return json(res, 200, await OTP.start("p", u.ph, b.lg));
      }
      if (p === "rpchk") { otpOf(b.tk).check("p", b.tk, b.otc); return json(res, 200, { ok: 1 }); }
      if (p === "rpset") {
        const t = otpOf(b.tk).verified(b.tk), u = b.tk[0] === "m" && core.getState().u.find(u => u.em === t.ph);
        ctx.rpPh = b.tk[0] === "m" ? u && u.ph : t.ph; b = { pw: b.pw, tk: b.tk }; }
      if (p === "register") { const t = otpOf(b.tk).check("r", b.tk, b.otc); b = t.data.b; ctx.pwh = t.data.pwh; }
    }
    const rid = String(req.headers["x-rid"] || ""), rk = ctx.s && /^[a-f0-9]{24}$/.test(rid) ? ctx.s.role + ctx.s.ph + p + rid : "";
    if (rk && RQ.has(rk)) { await saved(); return json(res, 200, RQ.get(rk).o); } // internet kesilip gaýtadan gelen sorag: ikinji sargyt açma
    n0 = core.getState().n.length; m0 = core.getState().mi || 0;
    if (p === "push") { // telefon ýazylýar ýa-da öçürilýär
      if (!cur) no_("e10");
      const c = push.clean(b.sub); if (!c) no_("e10");
      const o = String(req.headers.origin || ""), k = cur.s.role === "a" ? "admin" : cur.s.ph;
      psDrop(x => x.e === c.e);
      if (!b.off) {
        PS.push({ ...c, h: cur.h, role: cur.s.role, ph: cur.s.ph, lg: [0, 1, 2, 3].includes(b.lg) ? b.lg : 0, u: /^https:\/\/[a-z0-9.:-]{3,100}$/i.test(o) ? o : "", t: Date.now() });
        const L = PS.filter(x => (x.role === "a" ? "admin" : x.ph) === k); if (L.length > 6) psDrop(x => L.slice(0, -6).includes(x)); // bir adama iň köp 6 enjam
      }
      core.markDirty(); out = { ok: 1 };
    } else out = core.handle(p, b, ctx);
    if (p === "config") out.vapid = VK.pub;
    if (rk) RQ.set(rk, { o: out === undefined ? { ok: 1 } : out, t: Date.now() });
    if (p === "rpset") otpOf(b.tk).done(b.tk);
    if (core.takeDirty()) { wr = true; externalize(core.getState()); save(); }
    pushNew(p, ctx.s ? (ctx.s.role === "a" ? "admin" : ctx.s.ph) : null, n0, m0);
  } catch (e) {
    if (!/^(otpsend|otpre|rpsend|rpchk|phsend)$/.test(p)) rollback(); // bular maglumaty üýtgetmeýär
    if (e && e.code === "eNet") return json(res, 503, { err: "eNet" });
    if (e && e.code) return json(res, 400, { err: e.code }, setC ? { "Set-Cookie": setC } : null);
    console.error(new Date().toISOString(), "api", p, e);
    return json(res, 500, { err: "e10" });
  }
  // Supabase-e ýazylandygy tassyklanmasa "boldy" diýme. Sahypa gaýtadan iberende şol bir rid bilen gelýär, ikinji sargyt açylmaýar
  if (wr) try { await saved(); } catch (e) { return json(res, 503, { err: "eNet" }, setC ? { "Set-Cookie": setC } : null); }
  json(res, 200, out === undefined ? { ok: 1 } : out, setC ? { "Set-Cookie": setC } : null);
}
const saved = () => ST ? ST.flush().catch(e => { console.error(new Date().toISOString(), e.message); throw Object.assign(new Error("eNet"), { code: "eNet" }); }) : null;

const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
// Sahypa faýllary: gysylan görnüşi ýatda saklanýar; ETag üýtgemese telefon özündäki nusgany ulanýar (304)
const TXT = new Set([".html", ".js", ".css", ".svg", ".json", ".webmanifest"]);
const FC = new Map();
function fileOf(f, st) {
  const v = st.mtimeMs + "-" + st.size, c = FC.get(f);
  if (c && c.v === v) return c.p;
  const p = fs.promises.readFile(f).then(async raw => {
    const o = { raw, tag: 'W/"' + crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24) + '"' };
    if (TXT.has(path.extname(f).toLowerCase()) && raw.length > 1000) {
      const z = (fn, op) => new Promise((ok, no) => fn(raw, op, (e, b) => e ? no(e) : ok(b)));
      [o.br, o.gz] = await Promise.all([
        z(zlib.brotliCompress, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }),
        z(zlib.gzip, { level: 9 })
      ]);
    }
    return o;
  });
  p.catch(() => FC.delete(f));
  FC.set(f, { v, p });
  return p;
}
function onStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "");
  let f;
  if (url.startsWith("/u/")) {
    const n = url.slice(3);
    if (!/^[a-f0-9]{16,64}\.(jpg|png|webp|gif)$/.test(n)) return send(res, 404, "");
    f = path.join(UP, n);
  } else {
    let rel = "index.html";
    if (url !== "/") { try { rel = decodeURIComponent(url.slice(1)); } catch (e) { return send(res, 404, ""); } } // bozuk adres (/%)
    if (rel.includes("\0")) return send(res, 404, "");
    f = path.resolve(PUB, rel);
    if (!f.startsWith(PUB + path.sep)) return send(res, 404, "");
  }
  fs.stat(f, (err, st) => {
    if (err && ST && url.startsWith("/u/") && !req.again) { // serwer oýanandan soň surat diskde ýok: Supabase-den al
      req.again = 1;
      return ST.fetchImg(path.basename(f)).then(b => {
        if (!b) return send(res, 404, "");
        const tmp = f + "." + crypto.randomBytes(4).toString("hex"); fs.writeFileSync(tmp, b); fs.renameSync(tmp, f); onStatic(req, res, url);
      }).catch(e => { console.error(e.message); if (!res.headersSent) send(res, 502, "", { "Cache-Control": "no-store" }); });
    }
    if (err || !st.isFile()) return send(res, 404, "Tapylmady", { "Content-Type": "text/plain; charset=utf-8" });
    const ext = path.extname(f).toLowerCase();
    if (!url.startsWith("/u/")) return fileOf(f, st).then(o => {
      const H = { "Content-Type": MIME[ext] || "application/octet-stream", "Cache-Control": /^\/a\/[a-f0-9]{20}\.\w+$/.test(url) ? "public, max-age=31536000, immutable" : "no-cache", "ETag": o.tag, "Vary": "Accept-Encoding" };
      if (String(req.headers["if-none-match"] || "").split(",").some(x => x.trim().replace(/^W\//, "") === o.tag.slice(2))) return send(res, 304, undefined, H);
      const ae = res.ae, enc = o.br && /\bbr\b/.test(ae) ? "br" : o.gz && /\bgzip\b/.test(ae) ? "gzip" : "";
      const body = enc === "br" ? o.br : enc ? o.gz : o.raw;
      if (enc) H["Content-Encoding"] = enc;
      H["Content-Length"] = body.length;
      send(res, 200, req.method === "HEAD" ? undefined : body, H);
    }).catch(e => { console.error(e); if (!res.headersSent) send(res, 500, ""); });
    res.writeHead(200, Object.assign({}, SEC_H, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": st.size,
      "Cache-Control": "public, max-age=31536000, immutable"
    }));
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(f).on("error", () => res.destroy()).pipe(res);
  });
}

const server = http.createServer((req, res) => {
  const url = (req.url || "/").split("?")[0];
  res.ae = String(req.headers["accept-encoding"] || "");
  if (url === "/health") return json(res, 200, { ok: 1 });
  if (url.startsWith("/api/")) return onApi(req, res, url.slice(5)).catch(e => { console.error(e); try { json(res, 500, { err: "e10" }); } catch (_) {} });
  try { onStatic(req, res, url); } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, ""); }
});
// garaşylmadyk ýalňyşlyk serweri öçürmesin: ýaz we işlemegini dowam et
process.on("uncaughtException", e => console.error(new Date().toISOString(), "ýalňyşlyk", e));
process.on("unhandledRejection", e => console.error(new Date().toISOString(), "ýalňyşlyk", e));
server.requestTimeout = 120e3;

let READY = false; // maglumat doly okalmanka hiç zat ýazma: boş ýagdaý hakyky maglumatyň üstüne düşmesin
async function boot() {
  if (ST) { const txt = await ST.open(); VK = push.parse(await ST.secret("vapid", push.make)); load(txt); await ST.flush(60e3); }
  else load();
  READY = true;
  backup();
  listen();
}
setInterval(() => { cleanSessions(); backup(); try { save(); } catch (e) { console.error(e); } }, 3600e3).unref();
const stop = async () => { server.close(); try { if (READY) { save(); if (ST) await ST.flush(15e3); } } catch (e) { console.error(e.message); } process.exit(0); };
process.on("SIGTERM", stop); process.on("SIGINT", stop);
{ const f = path.join(PUB, "index.html"); fs.stat(f, (e, st) => { if (!e) fileOf(f, st).catch(() => {}); }); } // öňünden gysyp goý
const listen = () => server.listen(PORT, HOST, () => {
  console.log("ROMEX serweri işleýär: http://" + HOST + ":" + PORT + "  maglumat: " + (ST ? "Supabase" : DATA));
  console.log("Email kody: " + (!MOTP ? "öçük (mail.json ýok)" : MAILC.test ? "synag, kod şu ýere ýazylýar" : "ýanyk"));
  console.log("SMS kody: " + (!OTP ? "öçük (sms.json ýok)" : SMSC.test ? "synag, kod şu ýere ýazylýar" : "ýanyk"));
  if (!ADMH && !process.env.ROMEX_ADMIN_HASH && !fs.existsSync(ADM)) console.warn("ÜNS: admin paroly goýulmady. Goýmak üçin: node tools/set-admin.js");
});
boot().catch(e => { console.error("AÇYLMADY:", e.message); process.exit(1); });
