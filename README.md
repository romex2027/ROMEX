# ROMEX ОНЛАЙН МАГАЗИН

Hytaýdan Türkmenistana kargo we ROM SHOP onlaýn magazini: müşderi we admin sahypasy we serwer.

## Bukjalar
| Bukja | Näme |
|---|---|
| `src/app.html` | Saýtyň özi: dizaýn we ähli sahypalar. Dizaýn şu ýerde üýtgedilýär. Bu faýly brauzerde göni açsaňyz, synag görnüşinde işleýär (maglumat diňe şol brauzerde saklanýar). |
| `src/manifest.webmanifest`, `src/icons/` | Telefonda programma ýaly goşmak üçin |
| `server/` | Hakyky serwer: ähli maglumat şu ýerde saklanýar. Gurnamak gollanmasy: `server/README.md` |

## Gysgaça işletmek
    cd server
    node tools/build-client.js   # src/app.html → server/public/
    node tools/set-admin.js      # admin parolyny goý
    node server.js

Node.js 20+ gerek, başga bukja (npm install) gerek däl.

Öňki ýönekeý wersiýa (Express + SQLite) şu ammaryň git taryhynda saklanýar.
