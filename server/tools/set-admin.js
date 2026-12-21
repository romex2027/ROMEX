"use strict";
// Admin parolyny goýmak/üýtgetmek: node tools/set-admin.js
// Parol açyk saklanmaýar, diňe onuň hash-y data/admin.json faýlyna ýazylýar.
const fs = require("fs"), path = require("path"), readline = require("readline");
const { hashPw } = require("../core");
const DATA = path.resolve(process.env.ROMEX_DATA || path.join(__dirname, "..", "data"));
fs.mkdirSync(DATA, { recursive: true });
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question("Täze admin paroly (iň az 10 simwol): ", pw => {
  rl.close();
  pw = String(pw || "").trim();
  if (pw.length < 10) { console.error("Gaty gysga. Iň az 10 simwol."); process.exit(1); }
  fs.writeFileSync(path.join(DATA, "admin.json"), JSON.stringify({ h: hashPw(pw), t: Date.now() }), { mode: 0o600 });
  console.log("Admin paroly goýuldy. Serweri täzeden açmak gerek däl.");
});
