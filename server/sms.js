"use strict";
// SMS bilen tassyklaýyş kody. Sazlama faýly: ROMEX_DATA/sms.json (faýl ýok bolsa kod soralmaýar).
const crypto = require("crypto"), fs = require("fs"), path = require("path");

// SMS gijä galyp biler. Şonuň üçin: kod 30 minut işleýär, gaýtadan iberilende ŞOL BIR kod gidýär (haýsy SMS öň gelse-de dogry),
// kod diri wagty müşderä "garaş" diýip ýalňyşlyk berilmeýär, bilet (tk) bilen kod sahypasyna gaýdyp gelip bolýar.
const TTL = 30 * 60e3, GAPS = [60e3, 180e3], DAY = 24 * 3600e3, PER_PHONE = 3, TRIES = 8;
const err = c => Object.assign(new Error(c), { code: c });
const digits = ph => String(ph || "").replace(/\D/g, "");
// Bir SMS-e sygmagy üçin gysga; türkmen we türk hatlary ýönekeý harplar bilen
const TEXT = [
  c => `ROMEX kody: ${c}. Hic kime aytman.`,
  c => `Код ROMEX: ${c}. Никому не сообщайте.`,
  c => `ROMEX code: ${c}. Do not share it.`,
  c => `ROMEX kodu: ${c}. Kimseyle paylasmayin.`
];

function readConf(dir) {
  const f = path.join(dir, "sms.json");
  if (!fs.existsSync(f)) return null;
  const c = JSON.parse(fs.readFileSync(f, "utf8"));
  if (c.off) return null;
  for (const x of [c, c.backup]) if (x && !c.test && !/^https:\/\//.test(x.url || "")) throw new Error("sms.json: url https:// bilen başlamaly");
  c.prefix = (Array.isArray(c.prefix) && c.prefix.length ? c.prefix : ["993"]).map(String);
  c.perDay = c.perDay > 0 ? +c.perDay : 200;
  return c;
}
const fill = (x, v) => typeof x === "string" ? x.replace(/\{(to|num|text|subject|html)\}/g, (_, k) => v[k])
  : Array.isArray(x) ? x.map(y => fill(y, v))
  : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, fill(y, v)])) : x;

// k: näçenji SMS. Ätiýaçlyk hyzmat (backup) bar bolsa, 2-nji SMS başga ýoldan gidýär; biri işlemese beýlekisi synanyşylýar
async function deliver(c, num, text, k) {
  const L = [c].concat(c.backup ? [c.backup] : []); let e;
  for (let i = 0; i < L.length; i++) try { return await one(L[((k || 0) + i) % L.length], num, text); } catch (x) { e = x; }
  throw e;
}
async function one(c, num, text) {
  if (c.test) { console.log("SMS (synag) +" + num + ": " + text); return; }
  const v = { to: "+" + num, num, text }, enc = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, encodeURIComponent(x)]));
  const o = { method: c.method || "POST", headers: Object.assign({}, c.headers), redirect: "error", signal: AbortSignal.timeout(10e3) };
  if (c.json) { o.headers["Content-Type"] = "application/json"; o.body = JSON.stringify(fill(c.json, v)); }
  else if (c.form) o.body = new URLSearchParams(fill(c.form, v));
  const r = await fetch(fill(c.url, enc), o), t = await r.text();
  if (!r.ok || (c.okText && !t.includes(c.okText))) throw new Error("SMS hyzmaty: HTTP " + r.status);
}

// Kod nirä gidýär: telefon (SMS) ýa-da email (mail.js KIND)
const PHONE = {
  tag: "SMS", tk: "", key: digits, bad: "eO5", full: "eO3",
  ok: (n, conf) => conf.prefix.some(p => n.startsWith(p)) && !(n.startsWith("993") && n.length !== 11),
  letter: (lg, c) => (TEXT[lg] || TEXT[0])(c)
};

function create(conf, send, K) {
  K = K || PHONE;
  // M: belgi boýunça kod we hasap. T: biletler (brauzer diňe bileti saklaýar; at, parolyň hash-y şu ýerde)
  const M = new Map(), T = new Map();
  let day = 0, dayEnd = 0;
  send = send || deliver;
  setInterval(() => { const now = Date.now(); for (const [k, r] of M) if (now > r.reset && !(r.exp > now)) M.delete(k); for (const [k, t] of T) if (now > t.exp) T.delete(k); }, 10 * 60e3).unref();
  const tick = tk => { const t = typeof tk === "string" ? T.get(tk) : null; if (!t || Date.now() > t.exp) throw err("eO2"); return t; };
  // kd: "r" registrasiýa, "p" parol dikeltmek, "b" email hasabyna telefon goşmak
  async function start(kd, ph, lg, data, tk) {
    const n = K.key(ph), key = kd + n, now = Date.now();
    if (!K.ok(n, conf)) throw err(K.bad);
    let r = M.get(key);
    if (!r || now > r.reset) { r = { cnt: 0, reset: now + DAY, last: 0, code: r && r.code, exp: r && r.exp, tr: r && r.tr }; M.set(key, r); }
    const alive = !!r.code && now < r.exp, wait = r.cnt ? r.last + (GAPS[r.cnt - 1] || 0) - now : 0, full = r.cnt >= PER_PHONE;
    let sent = 0;
    if (!alive && full) throw err(K.full);
    if (!(alive && (wait > 0 || full))) {
      if (wait > 0) throw err("eO6");
      if (now > dayEnd) { day = 0; dayEnd = now + DAY; }
      if (day >= conf.perDay) { console.error(K.tag + ": günlük çäk doldy (" + conf.perDay + ")"); throw err("eO4"); }
      const old = Object.assign({}, r);
      if (!alive) { r.code = String(crypto.randomInt(0, 1e6)).padStart(6, "0"); r.tr = 0; }
      day++; r.cnt++; r.last = now; r.exp = now + TTL; // iberilýänçä ikinji haýyş SMS ibermesin
      try { await send(conf, n, K.letter(lg, r.code), r.cnt - 1); sent = 1; }
      catch (e) { Object.assign(r, old); console.error(new Date().toISOString(), K.tag, e.message); throw err("eO4"); }
    }
    tk = tk || K.tk + crypto.randomBytes(24).toString("hex");
    T.set(tk, { kd, ph, key, data, exp: r.exp });
    const t2 = Date.now();
    return { ok: 1, tk, sent, left: PER_PHONE - r.cnt, gap: r.cnt < PER_PHONE ? Math.max(0, Math.ceil((r.last + GAPS[r.cnt - 1] - t2) / 1000)) : 0, ttl: Math.ceil((r.exp - t2) / 1000) };
  }
  return {
    start,
    again(tk, lg) { const t = tick(tk); if (t.v) throw err("eO2"); return start(t.kd, t.ph, lg, t.data, tk); },
    check(kd, tk, code) {
      const t = tick(tk), r = M.get(t.key), c = String(code == null ? "" : code);
      if (t.kd !== kd || t.v || !r || !r.code || Date.now() > r.exp) throw err("eO2");
      if (!/^\d{6}$/.test(c) || !crypto.timingSafeEqual(Buffer.from(c), Buffer.from(r.code))) {
        if (++r.tr >= TRIES) { r.code = null; throw err("eO2"); }
        throw err("eO1");
      }
      r.code = null; // kod bir gezek ulanylýar
      if (kd === "p") { t.v = 1; t.exp = Date.now() + TTL; } else T.delete(tk);
      return t;
    },
    verified(tk) { const t = tick(tk); if (t.kd !== "p" || !t.v) throw err("eO2"); return t; },
    done(tk) { T.delete(tk); }
  };
}
module.exports = { readConf, create, deliver, digits, fill };
