"use strict";
// Synag SMS: node tools/test-sms.js +993XXXXXXXX   (sms.json ROMEX_DATA bukjasynda bolmaly)
const path = require("path"), sms = require("../sms");
const c = sms.readConf(path.resolve(process.env.ROMEX_DATA || path.join(__dirname, "..", "data"))), n = sms.digits(process.argv[2]);
if (!c) { console.error("sms.json ýok ýa-da öçük"); process.exit(1); }
if (n.length < 8) { console.error("Belgi ýazyň: node tools/test-sms.js +993XXXXXXXX"); process.exit(1); }
sms.deliver(c, n, "ROMEX synag SMS").then(() => console.log("Hyzmat kabul etdi. Telefona geldimi, barlaň."), e => { console.error("Ýalňyşlyk:", e.message); process.exit(1); });
