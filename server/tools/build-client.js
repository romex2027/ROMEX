"use strict";
// Sahypany serwer üçin taýýarlaýar: src/app.html → public/index.html
// Brauzerdäki synag serweri (localStorage) aýrylýar, ýerine hakyky serwere sorag goýulýar.
// Işletmek: node tools/build-client.js
const fs = require("fs"), path = require("path");
const SRC = path.resolve(process.argv[2] || path.join(__dirname, "..", "..", "src", "app.html"));
const OUT = path.join(__dirname, "..", "public", "index.html");
let s = fs.readFileSync(SRC, "utf8");

const a = s.indexOf("// ===== SYNAG REŽIMI");
if (a < 0) throw new Error("Synag bölegi tapylmady");
const i = s.indexOf("async function api(", a);
// api funksiýasynyň soňuny tap (setirler we regexler hasaba alnyp)
let k = s.indexOf("{", i), d = 0;
for (; k < s.length; k++) {
  const c = s[k];
  if (c === "{") d++;
  else if (c === "}") { if (--d === 0) break; }
  else if (c === '"' || c === "'" || c === "`") { const q = c; k++; while (s[k] !== q) { if (s[k] === "\\") k++; k++; } }
}
const API = `// ===== SERWER: ähli maglumat serwerde saklanýar =====
// Internet kesilse şol bir sargyt iki gezek ýazylmaz ýaly: gaýtadan iberilende şol bir "rid" gidýär
const API_R=new Map(),API_W={order:1,buy:1,csend:1,preq:1,wtop:1};
async function api(p,b){let r,j={},t=JSON.stringify(b||{}),h={"Content-Type":"application/json","X-R":"1"},k="";if(API_W[p]){k=p+t;let i=API_R.get(k);if(!i){i=[...crypto.getRandomValues(new Uint8Array(12))].map(x=>x.toString(16).padStart(2,"0")).join("");API_R.set(k,i)}h["X-Rid"]=i}
 const ac=new AbortController(),tm=setTimeout(()=>ac.abort(),t.length>2e4?12e4:3e4);
 try{r=await fetch("/api/"+p,{method:"POST",credentials:"same-origin",headers:h,body:t,signal:ac.signal});j=await r.text().then(x=>{try{return JSON.parse(x)}catch(e){return{err:r.ok?"e10":"eNet"}}})}catch(e){throw Object.assign(new Error("eNet"),{code:"eNet"})}finally{clearTimeout(tm)}
 if(k&&!(j&&j.err=="eNet"))API_R.delete(k);if(!r.ok||(j&&j.err))throw Object.assign(new Error((j&&j.err)||"e10"),{code:(j&&j.err)||"e10"});return j}`;
s = s.slice(0, a) + API + s.slice(k + 1);

// täze ýalňyşlyk habarlary
const KEYS = `eNet:["Internet ýok ýa-da serwer jogap bermeýär. Biraz soňra gaýtadan synanyşyň.","Нет интернета или сервер не отвечает. Попробуйте позже.","No internet or the server is not responding. Try again later.","İnternet yok veya sunucu yanıt vermiyor. Daha sonra tekrar deneyin."],
eRl:["Gaty köp synanyşyk. 15 minutdan soň gaýtadan synanyşyň.","Слишком много попыток. Попробуйте через 15 минут.","Too many attempts. Try again in 15 minutes.","Çok fazla deneme. 15 dakika sonra tekrar deneyin."],
`;
const m = s.indexOf("shpN:[");
if (m < 0) throw new Error("shpN açary tapylmady");
if (!s.includes("eNet:[")) s = s.slice(0, m) + KEYS + s.slice(m);

if (!s.includes('/*ERRURL*/""')) throw new Error("Ýalňyşlyk ýazgysy tapylmady");
s = s.replace('/*ERRURL*/""', '"/api/errlog"');

if (!s.includes("function vAdm(") || !s.includes("async function refresh(")) throw new Error("Sahypa doly däl: api bölegi ýalňyş kesildi");
if (/romex2026/.test(s)) throw new Error("Admin paroly sahypada galypdyr");
fs.mkdirSync(path.dirname(OUT), { recursive: true });
// Uly suratlar sahypanyň içinden aýratyn faýllara çykarylýar (/a/...): sahypa çalt açylýar, suratlar telefonda 1 ýyl saklanýar.
// Açylyş ekranynyň suraty (ilkinji <img>) içinde galýar, ol derrew görünmeli.
const AD = path.join(path.dirname(OUT), "a"), used = new Set();
fs.mkdirSync(AD, { recursive: true });
let first = 1, cut = 0;
s = s.replace(/data:image\/(webp|png|jpeg|gif);base64,([A-Za-z0-9+\/]{3000,}={0,2})/g, (all, ty, b64, at) => {
  if (first && /<img[^>]*src="$/.test(s.slice(Math.max(0, at - 80), at))) { first = 0; return all; }
  const buf = Buffer.from(b64, "base64"), n = require("crypto").createHash("sha256").update(buf).digest("hex").slice(0, 20) + "." + (ty === "jpeg" ? "jpg" : ty);
  if (!used.has(n)) { used.add(n); fs.writeFileSync(path.join(AD, n), buf); }
  cut += all.length;
  return "/a/" + n;
});
// Şriftler öz serwerimizden: Google açylmasa-da sahypa garaşman açylýar
const FD = path.join(__dirname, "..", "static", "f"), LK = /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*"[^>]*>/;
if (!LK.test(s)) throw new Error("Şrift setiri tapylmady");
const FC = fs.readFileSync(path.join(FD, "fonts.css"), "utf8").replace(/@([a-z-]+)@/g, (_, n) => {
  const buf = fs.readFileSync(path.join(FD, n + ".woff2")), h = require("crypto").createHash("sha256").update(buf).digest("hex").slice(0, 20) + ".woff2";
  used.add(h); fs.writeFileSync(path.join(AD, h), buf); return "/a/" + h;
});
s = s.replace(LK, () => "<style>" + FC + "</style>").replace(/<link rel="(preconnect|dns-prefetch)"[^>]*fonts\.(googleapis|gstatic)[^>]*>/g, "");
// Telefona gidýän bildirişleriň sözleri: sahypadaky sözlükden alynýar
{
  const at = s.indexOf("const K={"), j = s.indexOf("{", at); let k = j, d = 0;
  for (; k < s.length; k++) { const c = s[k]; if (c === "{") d++; else if (c === "}") { if (--d === 0) break; } else if (c === '"' || c === "'" || c === "`") { const q = c; k++; while (s[k] !== q) { if (s[k] === "\\") k++; k++; } } }
  const K = require("vm").runInNewContext("(" + s.slice(j, k + 1) + ")"), O = {};
  for (const x of Object.keys(K)) if (/^(n_\w+|s\d+[mwd]?|sC\d|rg_\w+|p[012]|r\d|r0[ac]|mn|pqT|pushA|pushI)$/.test(x)) O[x] = K[x];
  const c = /[,\s]CTN=(\{.*?\]\})/.exec(s); O.CTN = require("vm").runInNewContext("(" + c[1] + ")");
  for (const x of ["n_new", "n_acc", "n_st", "s1", "s11", "mn", "pqT", "pushA", "pushI", "r0c", "p0"]) if (!O[x]) throw new Error("Bildiriş sözi ýok: " + x);
  fs.writeFileSync(path.join(__dirname, "..", "push-text.json"), JSON.stringify(O));
}
for (const n of fs.readdirSync(AD)) if (/^[a-f0-9]{20}\.(webp|png|jpg|gif|woff2)$/.test(n) && !used.has(n) && Date.now() - fs.statSync(path.join(AD, n)).mtimeMs > 30 * 864e5) fs.unlinkSync(path.join(AD, n)); // 30 günden köne nusgalar
fs.writeFileSync(OUT, s);
// manifest, ikonlar we service worker
const SD = path.dirname(SRC), PD = path.dirname(OUT);
const cp = (a, b) => { if (fs.existsSync(a)) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); } };
cp(path.join(SD, "manifest.webmanifest"), path.join(PD, "manifest.webmanifest"));
if (fs.existsSync(path.join(SD, "icons"))) for (const f of fs.readdirSync(path.join(SD, "icons"))) cp(path.join(SD, "icons", f), path.join(PD, "icons", f));
cp(path.join(__dirname, "..", "static", "sw.js"), path.join(PD, "sw.js"));
console.log("Taýýar:", OUT, Math.round(s.length / 1024) + " KB");
