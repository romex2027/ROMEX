"use strict";
// Admin parolyny goýmak/üýtgetmek: node tools/set-admin.js
// Parol açyk saklanmaýar, diňe onuň hash-y data/admin.json faýlyna ýazylýar.
const fs = require("fs"), path = require("path");
const { hashPw } = require("../core"), ask = require("./ask");
const DATA = path.resolve(process.env.ROMEX_DATA || path.join(__dirname, "..", "data"));
fs.mkdirSync(DATA, { recursive: true });
(async () => {
  const pw = await ask("Täze admin paroly (iň az 10 simwol, ýazanyňda ekranda görünmeýär): ", true);
  if (pw.length < 10) { console.error("Gaty gysga. Iň az 10 simwol. Hiç zat üýtgemedi."); process.exit(1); }
  if (await ask("Ýene bir gezek ýaz: ", true) !== pw) { console.error("Iki parol deň däl. Hiç zat üýtgemedi."); process.exit(1); }
  fs.writeFileSync(path.join(DATA, "admin.json"), JSON.stringify({ h: hashPw(pw), t: Date.now() }), { mode: 0o600 });
  console.log("Admin paroly goýuldy. Serweri täzeden açmak gerek däl.");
})();
