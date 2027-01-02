"use strict";
// Render/Supabase synag serwerindäki maglumaty VPS-iň diskine geçirmek. Serwerde: romex-import
// Supabase-den diňe OKAÝAR, ol ýerde hiç zat üýtgemeýär. Açar ekranda görünmeýär we hiç ýere ýazylmaýar.
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const store = require("../store"), ask = require("./ask");
const DATA = path.resolve(process.env.ROMEX_DATA || path.join(__dirname, "..", "data")), DB = path.join(DATA, "db.json"), UP = path.join(DATA, "u");
const cnt = d => ["u", "o", "p"].map(k => (d[k] || []).length);
const put = (f, b) => { fs.writeFileSync(f + ".tmp", b, { mode: 0o600 }); fs.renameSync(f + ".tmp", f); };
(async () => {
  fs.mkdirSync(UP, { recursive: true });
  const cur = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, "utf8")).data || {} : {};
  const url = process.env.SUPABASE_URL || await ask("SUPABASE_URL (https://....supabase.co): ");
  const key = process.env.SUPABASE_KEY || await ask("SUPABASE_KEY (goyanda ekranda gorunmeyar): ", true);
  const C = store.conf({ SUPABASE_URL: url, SUPABASE_KEY: key, ROMEX_STORE_TEST: process.env.ROMEX_STORE_TEST });
  if (!C) throw new Error("salgy we acar gerek");
  const H = Object.assign({ apikey: C.key }, C.key.startsWith("eyJ") ? { Authorization: "Bearer " + C.key } : {});
  const get = p => fetch(C.url + p, { headers: H, signal: AbortSignal.timeout(60e3) });
  const r = await get("/rest/v1/romex_kv?select=v,t&k=eq.db");
  if (!r.ok) throw new Error("Supabase " + r.status + (r.status === 401 ? ": acar yalnys" : ""));
  const L = await r.json(); if (!L[0]) throw new Error("Supabase-de maglumat yok");
  const data = JSON.parse(zlib.gunzipSync(Buffer.from(L[0].v, "base64")).toString("utf8")).data || {};
  // üstüne ýazmazdan öň: bu serwerde eýýäm hasap ýa-da sargyt bar bolsa dur
  const [u, o] = cnt(cur);
  if ((u || o) && !process.argv.includes("--ustune")) throw new Error("bu serwerde eyyam " + u + " hasap, " + o + " sargyt bar. Hic zat uytgedilmedi");
  // ilki suratlar, soň maglumat: ýarym ýolda kesilse, öňki ýagdaý galýar
  const N = [...new Set(JSON.stringify(data).match(/\/u\/[a-f0-9]{16,64}\.(?:jpg|png|webp|gif)/g) || [])].map(x => x.slice(3)).filter(n => !fs.existsSync(path.join(UP, n)));
  let ok = 0; const miss = [];
  const one = async n => {
    for (let i = 0; ; i++) try {
      const x = await get("/storage/v1/object/romex/" + n);
      if (x.ok) { put(path.join(UP, n), Buffer.from(await x.arrayBuffer())); ok++; return; }
      if (x.status === 404 || /not.?found/i.test(await x.text())) { miss.push(n); return; }
      throw new Error("surat " + x.status);
    } catch (e) { if (i > 2) throw e; await new Promise(s => setTimeout(s, 1000 * (i + 1))); }
  };
  for (let i = 0; i < N.length; i += 6) await Promise.all(N.slice(i, i + 6).map(one));
  if (fs.existsSync(DB)) fs.copyFileSync(DB, path.join(DATA, "db-import-onki-" + Date.now() + ".json"));
  // sessiýalar we bildiriş ýazgylary köne salga degişli, geçirilmeýär: her kim täzeden girer
  put(DB, JSON.stringify({ v: 1, saved: Date.now(), data, ss: {}, ps: [] }));
  const c = cnt(data);
  console.log("GECIRILDI: " + c[0] + " hasap, " + c[1] + " sargyt, " + c[2] + " haryt, " + ok + " surat" + (miss.length ? ". Supabase-de tapylmadyk surat: " + miss.length : ""));
  console.log("Sonky yazgy: " + L[0].t);
})().catch(e => { console.error("GECIRILMEDI: " + e.message); process.exit(1); });
