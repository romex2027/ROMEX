"use strict";
// Maglumaty Supabase-de saklamak (diski hemişelik bolmadyk serwerler üçin, meselem Render mugt).
// Diňe SUPABASE_URL we SUPABASE_KEY goýlan bolsa işleýär. Goýulmasa, serwer öňküsi ýaly öz diskinde saklaýar.
// Bir wagtda diňe BIR serwer ýazyp bilýär: her ýazgy "ver" sanyny barlaýar, täze serwer açylanda köne serweriň ýazgysy kabul edilmeýär.
const crypto = require("crypto"), zlib = require("zlib"), { promisify } = require("util");
const gz = promisify(zlib.gzip), wait = ms => new Promise(r => setTimeout(r, ms));
const CT = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" }, BUCKET = "romex";

function conf(env) {
  const url = String(env.SUPABASE_URL || "").trim().replace(/\/+(rest\/v1\/?)?$/, ""), key = String(env.SUPABASE_KEY || "").trim();
  if (!url && !key) return null;
  if (!url || !key) throw new Error("SUPABASE_URL we SUPABASE_KEY ikisi hem gerek");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && !(env.ROMEX_STORE_TEST && /^http:\/\/127\.0\.0\.1:\d+$/.test(url))) throw new Error("SUPABASE_URL ýalňyş. Şeýle bolmaly: https://xxxx.supabase.co");
  if (/[^\x21-\x7e]/.test(key) || /^sb_secret_.{0,9}$/.test(key)) throw new Error("SUPABASE_KEY doly däl: açary Supabase sahypasyndaky göçürmek düwmesi bilen täzeden alyň (sb_secret_ sözünden soň uzyn harp-san bolmaly)");
  let role = key.startsWith("sb_secret_") ? "service_role" : "";
  if (key.startsWith("eyJ")) try { role = JSON.parse(Buffer.from(key.split(".")[1], "base64url")).role; } catch (e) {}
  if (role !== "service_role") throw new Error("SUPABASE_KEY ýalňyş: gizlin açar gerek (sb_secret_... ýa-da service_role), publishable/anon däl");
  return { url, key };
}

function create(C, die) {
  const me = crypto.randomBytes(8).toString("hex");
  const H = Object.assign({ apikey: C.key }, C.key.startsWith("eyJ") ? { Authorization: "Bearer " + C.key } : {});
  const call = (p, o = {}, ms = 15e3) => fetch(C.url + p, Object.assign({}, o, { headers: Object.assign({}, H, o.headers), signal: AbortSignal.timeout(ms) }));
  async function rest(q, method, body, prefer) {
    const r = await call("/rest/v1/romex_kv" + q, { method: method || "GET", body: body && JSON.stringify(body), headers: Object.assign(body ? { "Content-Type": "application/json" } : {}, prefer ? { Prefer: prefer } : {}) });
    const x = await r.text();
    if (!r.ok) throw Object.assign(new Error("Supabase " + r.status + ": " + x.slice(0, 200)), { status: r.status });
    return x ? JSON.parse(x) : [];
  }
  const get = async k => { const L = await rest("?select=v,ver,w&k=eq." + encodeURIComponent(k)); if (!Array.isArray(L)) throw new Error("Supabase: garaşylmadyk jogap"); return L[0] || null; };
  const pack = async t => (await gz(t)).toString("base64"), unpack = v => zlib.gunzipSync(Buffer.from(v, "base64")).toString("utf8");
  const insert = (k, v) => rest("?on_conflict=k", "POST", { k, v, ver: 1, w: me }, "resolution=ignore-duplicates,return=representation");
  let ver = 0, dead = false;
  // ver gabat gelse ýaz. 1 = ýazyldy, 0 = başga serwer ýazypdyr
  async function put(v) {
    const L = await rest("?k=eq.db&ver=eq." + ver + "&select=ver", "PATCH", { v, ver: ver + 1, w: me, t: new Date().toISOString() }, "return=representation");
    if (L.length) { ver = L[0].ver; return 1; }
    const c = await get("db"); // öňki soragymyz ýazylyp, jogaby ýolda ýiten bolmagy mümkin
    if (c && c.w === me && c.ver > ver) { ver = c.ver; return put(v); }
    return 0;
  }

  // ---------- açylyş: maglumaty al we eýeçiligi öz üstüňe geçir ----------
  async function open() {
    let e;
    for (let i = 0; i < 6; i++) {
      if (i) await wait(Math.min(2e3 * i, 8e3));
      try {
        const b = await call("/storage/v1/bucket", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false }) });
        if (!b.ok) { const x = await b.text(); if (!/already exists|duplicate/i.test(x)) throw Object.assign(new Error("Supabase Storage " + b.status + ": " + x.slice(0, 200)), { status: b.status }); }
        let r = await get("db");
        if (!r) { await insert("db", await pack(JSON.stringify({ data: {}, ss: {} }))); r = await get("db"); if (!r) throw new Error("Supabase: ilkinji ýazgy döremedi"); }
        const txt = unpack(r.v); JSON.parse(txt); ver = r.ver;
        if (!await put(r.v)) throw new Error("Supabase: başga serwer ýazýar, gaýtalanýar");
        opened = true; return txt;
      } catch (x) {
        e = x; console.error("Supabase:", x.message);
        if (x.status === 401 || x.status === 403) throw new Error("Supabase açary kabul etmedi (SUPABASE_KEY-i ýa-da deploy/supabase.sql işledilendigini barlaň)");
        if (x.status === 404) throw new Error("romex_kv tablisasy ýok: deploy/supabase.sql ýazgysyny Supabase SQL Editor-de işlediň");
      }
    }
    throw e;
  }
  async function secret(k, make) { // hemişelik gizlin faýl (vapid)
    let r = await get(k);
    if (!r) { await insert(k, make()); r = await get(k); }
    if (!r) throw new Error("Supabase: " + k + " ýazylmady");
    return r.v;
  }

  // ---------- ýazmak: iň soňky ýagdaý, suratlar öňünden ----------
  let cur = null, seq = 0, done = 0, run = false, day = "";
  const imgs = new Map(); let W = [];
  const settle = () => { W = W.filter(w => done >= w.s ? (w.ok(), false) : true); };
  let opened = false;
  function mark(txt) { if (!opened) return; cur = txt; seq++; loop(); }
  const known = new Set(); // bu serwer ýüklän ýa-da alan suratlar
  function image(name, buf) { if (!known.has(name)) imgs.set(name, buf); }
  async function up(name, buf) {
    const r = await call("/storage/v1/object/" + BUCKET + "/" + name, { method: "POST", headers: { "Content-Type": CT[name.split(".")[1]], "x-upsert": "true", "Cache-Control": "max-age=31536000" }, body: buf }, 60e3);
    const x = await r.text(); if (!r.ok) throw new Error("Supabase surat " + r.status + ": " + x.slice(0, 200));
    imgs.delete(name); known.add(name);
  }
  async function loop() {
    if (run || dead) return; run = true; let bad = 0;
    while (done < seq && !dead) {
      const s = seq, txt = cur;
      try {
        const L = [...imgs]; for (let i = 0; i < L.length; i += 4) await Promise.all(L.slice(i, i + 4).map(([n, b]) => up(n, b)));
        const v = await pack(txt);
        if (!await put(v)) { dead = true; W.forEach(w => w.no(new Error("täze serwer açyldy"))); W = []; die(); break; }
        done = s; bad = 0; settle();
        const d = new Date().toISOString().slice(0, 10);
        if (d !== day) { day = d; daily(d, v).catch(e => { day = ""; console.error("Supabase nusga:", e.message); }); }
      } catch (e) { bad++; console.error(new Date().toISOString(), "Supabase ýazylmady:", e.message); await wait(Math.min(500 * 2 ** bad, 15e3)); }
    }
    run = false;
  }
  async function daily(d, v) {
    await insert("bk-" + d, v);
    const L = await rest("?select=k&k=like.bk-*&order=k.desc&offset=14");
    for (const x of L) await rest("?k=eq." + encodeURIComponent(x.k), "DELETE");
  }
  // şu wagta çenli bolan ähli üýtgeşme ýazylýança garaş
  function flush(ms) {
    if (dead) return Promise.reject(new Error("täze serwer açyldy"));
    if (done >= seq) return Promise.resolve();
    return new Promise((ok, no) => {
      const w = { s: seq, ok: () => { clearTimeout(t); ok(); }, no: e => { clearTimeout(t); no(e); } };
      const t = setTimeout(() => { W = W.filter(x => x !== w); no(new Error("Supabase jogap bermeýär")); }, ms || 20e3);
      W.push(w);
    });
  }
  // ---------- surat okamak ----------
  const F = new Map();
  function fetchImg(name) {
    if (imgs.has(name)) return Promise.resolve(imgs.get(name));
    if (!F.has(name)) F.set(name, call("/storage/v1/object/" + BUCKET + "/" + name, {}, 30e3).then(async r => {
      if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); known.add(name); return b; }
      const x = await r.text(); if (r.status === 404 || /not.?found/i.test(x)) return null; throw new Error("Supabase surat " + r.status);
    }).finally(() => F.delete(name)));
    return F.get(name);
  }
  return { open, secret, mark, image, flush, fetchImg };
}
module.exports = { conf, create };
