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
async function api(p,b){let r,j={};try{r=await fetch("/api/"+p,{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json","X-R":"1"},body:JSON.stringify(b||{})})}catch(e){throw Object.assign(new Error("eNet"),{code:"eNet"})}
 try{j=await r.json()}catch(e){j={err:r.ok?"e10":"eNet"}}if(!r.ok||(j&&j.err))throw Object.assign(new Error((j&&j.err)||"e10"),{code:(j&&j.err)||"e10"});return j}`;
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
fs.writeFileSync(OUT, s);
// manifest, ikonlar we service worker
const SD = path.dirname(SRC), PD = path.dirname(OUT);
const cp = (a, b) => { if (fs.existsSync(a)) { fs.mkdirSync(path.dirname(b), { recursive: true }); fs.copyFileSync(a, b); } };
cp(path.join(SD, "manifest.webmanifest"), path.join(PD, "manifest.webmanifest"));
if (fs.existsSync(path.join(SD, "icons"))) for (const f of fs.readdirSync(path.join(SD, "icons"))) cp(path.join(SD, "icons", f), path.join(PD, "icons", f));
cp(path.join(__dirname, "..", "static", "sw.js"), path.join(PD, "sw.js"));
console.log("Taýýar:", OUT, Math.round(s.length / 1024) + " KB");
