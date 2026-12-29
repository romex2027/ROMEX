"use strict";
// Telefonyň ekranyna gelýän bildiriş (Web Push, RFC 8291 + VAPID). Daşarky bukja gerek däl.
// Açar (vapid.json) ilkinji gezek özi döreýär we ROMEX_DATA-da saklanýar. Ony pozmaň: pozulsa, ähli telefonlar täzeden ýazylmaly.
const crypto = require("crypto"), fs = require("fs"), path = require("path");
const T = (() => { try { return require("./push-text.json"); } catch (e) { return {}; } })(); // tools/build-client.js döredýär

const b64 = b => Buffer.from(b).toString("base64url"), un = s => Buffer.from(String(s || ""), "base64url");
const hm = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
// Diňe brauzerleriň hakyky bildiriş serwerleri (serweri başga salgylara sorag ibermäge ulanyp bolmaz ýaly)
const HOSTS = /^(fcm\.googleapis\.com|jmt17\.google\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)$/;
const TEST = process.env.ROMEX_PUSH_TEST || ""; // diňe synag üçin: "http://127.0.0.1:PORT/"

const make = () => JSON.stringify({ jwk: crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" }).privateKey.export({ format: "jwk" }) });
function keys(dir) {
  const f = path.join(dir, "vapid.json");
  if (!fs.existsSync(f)) fs.writeFileSync(f, make(), { mode: 0o600 });
  return parse(fs.readFileSync(f, "utf8"));
}
function parse(txt) {
  const { jwk } = JSON.parse(txt);
  return { priv: crypto.createPrivateKey({ key: jwk, format: "jwk" }), pub: b64(Buffer.concat([Buffer.from([4]), un(jwk.x), un(jwk.y)])) };
}
// Brauzerden gelen ýazgyny barla
function clean(s) {
  try {
    const e = String(s.endpoint || ""), k = String(s.keys.p256dh || ""), a = String(s.keys.auth || ""), u = new URL(e);
    if (e.length > 1000 || !((u.protocol === "https:" && !u.port && !u.username && HOSTS.test(u.hostname)) || (TEST && e.startsWith(TEST)))) return null;
    if (un(k).length !== 65 || un(k)[0] !== 4 || un(a).length !== 16) return null;
    crypto.ECDH.convertKey(un(k), "prime256v1"); // nokat egriniň üstünde bolmaly
    return { e, k, a };
  } catch (x) { return null; }
}
function encrypt(sub, text) {
  const ua = un(sub.k), dh = crypto.createECDH("prime256v1"), as = dh.generateKeys(), salt = crypto.randomBytes(16);
  const ikm = hm(hm(un(sub.a), dh.computeSecret(ua)), Buffer.concat([Buffer.from("WebPush: info\0"), ua, as, Buffer.from([1])]));
  const prk = hm(salt, ikm), cek = hm(prk, "Content-Encoding: aes128gcm\0\x01").subarray(0, 16), iv = hm(prk, "Content-Encoding: nonce\0\x01").subarray(0, 12);
  const c = crypto.createCipheriv("aes-128-gcm", cek, iv), body = Buffer.concat([c.update(Buffer.from(text)), c.update(Buffer.from([2])), c.final(), c.getAuthTag()]);
  const h = Buffer.alloc(5); h.writeUInt32BE(4096); h[4] = as.length;
  return Buffer.concat([salt, h, as, body]);
}
function jwt(K, aud, sub) {
  const p = b64(JSON.stringify({ typ: "JWT", alg: "ES256" })) + "." + b64(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub }));
  return p + "." + b64(crypto.sign("sha256", Buffer.from(p), { key: K.priv, dsaEncoding: "ieee-p1363" }));
}
// → "ok" | "gone" (telefon ýazgysy öldi) | "again" (soň gaýtala) | "bad"
async function one(K, sub, msg) {
  try {
    const r = await fetch(sub.e, {
      method: "POST", redirect: "manual", signal: AbortSignal.timeout(15e3), body: encrypt(sub, JSON.stringify(msg)),
      headers: { "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "259200", Urgency: "high", Topic: msg.g, Authorization: "vapid t=" + jwt(K, new URL(sub.e).origin, sub.u || "https://romex.invalid") + ", k=" + K.pub }
    });
    r.body && r.body.cancel().catch(() => {});
    if (r.status >= 200 && r.status < 300) return "ok";
    if (r.status === 404 || r.status === 410) return "gone";
    if (r.status === 429 || r.status >= 500) return "again";
    console.error("push", r.status, new URL(sub.e).host); return "bad";
  } catch (e) { return "again"; }
}

// ---------- ýazgy (sahypadaky ntx() bilen birmeňzeş) ----------
const t = (l, k, ...a) => (T[k] ? T[k][l] : "").replace(/\{(\d)\}/g, (m, i) => a[i] == null ? "" : a[i]);
const M = (l, n) => Math.round((+n || 0) * 100) / 100 + " " + t(l, "mn");
const datTk = x => /şäheri/.test(x) ? x.replace(/şäheri/, "şäherine") : /etraby$/.test(x) ? x.replace(/etraby$/, "etrabyna") : /etrap$/.test(x) ? x + "a" : x + "-a";
function stl(l, o, n) {
  if (o && o.k !== "m" && (n === 3 || n === 4 || (n === 2 && o.src && o.src !== "CN"))) { const c = T.CTN && T.CTN[o.src || "CN"]; if (c) return t(l, "sC" + n, c[l]); }
  const a = (o && o.adr) || {}, d = String(a.dt || "").trim(), w = a.wl;
  if (n === 2 && o && o.k === "m") return t(l, "s2m");
  if ((n === 7 || n === 8) && w && w !== "AS" && w !== "AR" && T["rg_" + w]) return t(l, "s" + n + "w", t(l, "rg_" + w));
  if ((n === 9 || n === 10) && d) return t(l, "s" + n + "d", l === 0 ? datTk(d) : d);
  return t(l, "s" + n);
}
const nm = x => String(x || "").replace(/ · [^·]*$/, ""); // gulplanan ekranda telefon belgisi / email görünmesin
function text(l, n, o) {
  const A = (n.a || []).slice(), k = n.k;
  if (k === "n_new") { if (typeof A[2] === "number") A[2] = "¥" + A[2]; A[1] = nm(A[1]); A[3] = M(l, A[3]); A[4] = t(l, "p" + A[4]); }
  else if (k === "n_mnew" || k === "n_wd" || k === "n_ed") A[1] = nm(A[1]);
  else if (k === "n_st" || k === "n_st2") { A[1] = stl(l, o, A[1]); A[2] = M(l, A[2]); A[3] = M(l, A[3]); }
  else if (k === "n_cg") { A[1] = M(l, A[1]); A[2] = M(l, A[2]); }
  else if (k === "n_wt") { A[0] = nm(A[0]); A[1] = M(l, A[1]); }
  else if (k === "n_op") { A[1] = nm(A[1]); A[2] = M(l, A[2]); }
  else if (k === "n_opk" || k === "n_opn") A[1] = M(l, A[1]);
  else if (k === "n_wok" || k === "n_wno" || k === "n_wad") A[0] = M(l, A[0]);
  else if (k === "n_cx" || k === "n_cxc") A[1] = +A[1] === 4 ? A[2] || t(l, "r4") : t(l, +A[1] === 0 ? (k === "n_cx" ? "r0c" : "r0a") : "r" + A[1]);
  else if (k === "n_fp" || k === "n_dl") return t(l, k, "", A[1]).replace(" ()", "");
  return t(l, k, ...A);
}
module.exports = { keys, make, parse, clean, one, text, t, encrypt };
