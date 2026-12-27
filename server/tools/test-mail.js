"use strict";
// Synag hat: node tools/test-mail.js adyňyz@gmail.com   (mail.json ROMEX_DATA bukjasynda bolmaly)
const path = require("path"), mail = require("../mail");
const c = mail.readConf(path.resolve(process.env.ROMEX_DATA || path.join(__dirname, "..", "data"))), to = mail.norm(process.argv[2]);
if (!c) { console.error("mail.json ýok ýa-da öçük"); process.exit(1); }
if (!mail.KIND.ok(to)) { console.error("Email ýazyň: node tools/test-mail.js adyňyz@gmail.com"); process.exit(1); }
mail.deliver(c, to, mail.letter(0, "123456")).then(() => console.log("Hyzmat kabul etdi. Hat geldimi, Spam bukjasyny hem barlaň."), e => { console.error("Ýalňyşlyk:", e.message); process.exit(1); });
