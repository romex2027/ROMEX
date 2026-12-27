"use strict";
// Email bilen tassyklaýyş kody. Sazlama faýly: ROMEX_DATA/mail.json (faýl ýok bolsa emaile kod gitmeýär).
const fs = require("fs"), path = require("path");
const { fill } = require("./sms");
const EM = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,20}$/;
const norm = e => String(typeof e === "string" ? e : "").trim().toLowerCase();

const L = [
  { l: "tk", s: "ROMEX kody", h: "Tassyklaýyş kody", p: "Bu kody ROMEX saýtynda ýazyň:", n: "Kod 30 minut işleýär. Ony hiç kime aýtmaň.", i: "Kody siz soramadyk bolsaňyz, bu hata üns bermäň." },
  { l: "ru", s: "Код ROMEX", h: "Код подтверждения", p: "Введите этот код на сайте ROMEX:", n: "Код действует 30 минут. Никому его не сообщайте.", i: "Если вы не запрашивали код, просто не обращайте внимания на это письмо." },
  { l: "en", s: "ROMEX code", h: "Confirmation code", p: "Enter this code on the ROMEX site:", n: "The code works for 30 minutes. Do not share it.", i: "If you did not request a code, you can ignore this email." },
  { l: "tr", s: "ROMEX kodu", h: "Onay kodu", p: "Bu kodu ROMEX sitesine girin:", n: "Kod 30 dakika geçerlidir. Kimseyle paylaşmayın.", i: "Kodu siz istemediyseniz bu e-postayı dikkate almayın." }
];
const letter = (lg, c) => {
  const x = L[lg] || L[0];
  return {
    subject: `${x.s}: ${c}`,
    text: `${x.p}\n\n${c}\n\n${x.n}\n${x.i}\n\nROMEX ONLINE SHOP`,
    html: `<!DOCTYPE html><html lang="${x.l}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body style="margin:0;padding:0;background:#f4f1ec">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ec"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:420px;background:#ffffff;border-radius:18px;overflow:hidden;font-family:-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<tr><td align="center" bgcolor="#0b0f1c" style="padding:20px;font-size:24px;font-weight:800;letter-spacing:1px;color:#e3262c">ROM<span style="color:#ffc21a">EX</span><div style="font-size:9px;font-weight:600;letter-spacing:4px;color:#ffffff;padding-top:4px">ONLINE SHOP</div></td></tr>
<tr><td align="center" style="padding:28px 24px 8px;font-size:19px;font-weight:700;color:#1d1714">${x.h}</td></tr>
<tr><td align="center" style="padding:0 24px 18px;font-size:14px;line-height:1.5;color:#6f655e">${x.p}</td></tr>
<tr><td align="center" style="padding:0 24px"><div style="display:inline-block;padding:14px 20px 14px 28px;border-radius:14px;background:#f7f3ed;font-size:30px;font-weight:700;letter-spacing:8px;color:#1d1714">${c}</div></td></tr>
<tr><td align="center" style="padding:18px 24px 6px;font-size:13px;line-height:1.5;color:#1d1714">${x.n}</td></tr>
<tr><td align="center" style="padding:0 24px 28px;font-size:12px;line-height:1.5;color:#8b8179">${x.i}</td></tr>
</table></td></tr></table></body></html>`
  };
};

function readConf(dir) {
  const f = path.join(dir, "mail.json");
  if (!fs.existsSync(f)) return null;
  const c = JSON.parse(fs.readFileSync(f, "utf8"));
  if (c.off) return null;
  if (!c.test && (!/^https:\/\//.test(c.url || "") || !c.json)) throw new Error("mail.json: url https:// bilen başlamaly, json bolmaly");
  c.perDay = c.perDay > 0 ? +c.perDay : 100;
  return c;
}
async function deliver(c, to, m) {
  if (c.test) { console.log("EMAIL (synag) " + to + ": " + m.subject); return; }
  const r = await fetch(c.url, { method: "POST", headers: Object.assign({}, c.headers, { "Content-Type": "application/json" }), body: JSON.stringify(fill(c.json, { to, subject: m.subject, text: m.text, html: m.html })), redirect: "error", signal: AbortSignal.timeout(10e3) });
  await r.text();
  if (!r.ok) throw new Error("email hyzmaty: HTTP " + r.status);
}
// sms.js-däki kod ulgamy üçin email görnüşi
const KIND = { tag: "email", tk: "m", key: norm, ok: e => EM.test(e), bad: "eEm", full: "eM3", letter };
module.exports = { readConf, deliver, letter, norm, KIND };
