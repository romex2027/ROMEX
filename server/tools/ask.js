"use strict";
// Terminalda sorag bermek. hide: ýazylýan zat (parol, açar) ekranda görünmeýär
const readline = require("readline");
let rest = null; // terminal bolmasa (synag) ähli setirler birden okalýar
module.exports = (q, hide) => new Promise(ok => {
  process.stdout.write(q);
  if (!process.stdin.isTTY) { if (!rest) rest = require("fs").readFileSync(0, "utf8").split("\n"); process.stdout.write("\n"); return ok((rest.shift() || "").trim()); }
  const out = new (require("stream").Writable)({ write: (c, e, f) => { if (!hide) process.stdout.write(c); f(); } });
  const rl = readline.createInterface({ input: process.stdin, output: out, terminal: true });
  rl.on("SIGINT", () => { process.stdout.write("\n"); process.exit(130); });
  rl.question(hide ? "" : q, a => { rl.close(); if (hide) process.stdout.write("\n"); ok(a.trim()); });
});
