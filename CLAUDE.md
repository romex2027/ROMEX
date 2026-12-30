# ROMEX: kararlar we düzgünler

Ýagdaý: 30.12.2026. Kod bilen gapma-garşy gelse, koda ynan.

## 1. NÄHILI IŞLEMELI
- Hemişe türkmençe jogap ber. Gysga, dogruçyl. Ýalňyş pikir bolsa aýt.
- Diňe soralan zady et, soralmadyk täzelik goşma.
- GitHub-a diňe her gezek rugsat alnandan soň ýükle.
- Parol, kart belgisi, SMS kody, gizlin açar soralmaýar we ýazylmaýar.
- Birbada iki söhbetde kod düzedilmeýär.

## 2. TASLAMA
- Bölümleri: kargo (Hytaý -> Türkmenistan), ROM SHOP, çat, gapjyk, admin.
- Romex bir adamyň işi: "kompaniýa" diýilmeýär.
- Diller: TM, RU, EN, TR.
- Kod: GitHub romex2027/ROMEX (gizlin), main şahasy.
  src/app.html = programma (uly faýl, bölekläp okamaly)
  server/server.js, core.js, store.js, push.js, sms.js, mail.js = serwer
  server/tools/build-client.js = müşderi sahypasyny ýygnaýar
  Üns: app.html-däki synag API üýtgese, server/core.js hem deň üýtgemeli.
- main-e her ýükleme Render saýtyny özi täzeleýär.
- Synag saýty: https://romex-0qmr.onrender.com  (admin: /#admin)
- Maglumat: Supabase "romex" taslamasy. Köne "ROMEX SHOP" taslamasyna DEGME.

## 3. DIZAÝN
- Premium, arassa, deň hatarly. Kiçi we näzik düwmeler, gödek/uly däl.
- 360-390px ekranda, açyk we garaňky görnüşde barla.
- Tekst: iOS şrifti (Inter ätiýaçlyk). Sözbaşylar: Oswald, galyň, baş harp.
- Halanmaýar: guty içinde guty, emoji, gaýtalanýan maglumat,
  düwmäniň astynda galan ýazgy, agyr reňkli uly düwmeler.
- Halanýar: iOS tegelekleri, inçe çyzykly sanaw, sagda deňlenen bahalar, aýna düwme.
- Üç görnüş: Ak, Sarymtyl (adaty), Garaňky.
- Haryt kartynyň ýerleşişi we sumka logosy üýtgedilmeýär.
- Töleg reňkleri: ýaşyl / sary / gyzyl.
- Kargo reňkleri: Gara ýol ýaşyl, Howa ýoly sary, Ekspress gyzyl.
- Häzir dizaýn gutaran hasaplanýar, soralmasa üýtgetme.

## 4. IŞ DÜZGÜNLERI
- Kargo 1 kg: Gara ýol 3 $, Howa ýoly 7 $, Ekspress 10 $.
- Möhlet: 35-45 / 7-15 / 5-7 gün.
- Kargo tölegi daşary ýurt ammarynda agram boýunça hasaplanýar.
- Kurs, baha, möhlet: admin goýýar, kod bilen üýtgetme.
- Habarlaşmak: diňe WhatsApp we imo.
- Nagt öňünden töleg bolýar, admin müşderi bilen habarlaşýar.
- Sargydy kabul etmek = pul alyndy DÄL. Admin aýratyn belleýär.
- Ölçeg kepilligi 24 sagat. Çaga sargydynda jynsy gerek.
- Haryt ýazgysynda "Hytaýdan" ýazylmaýar. "Elde bar" galýar.
- Hasapdan çykanda sebet arassalanmaýar.
- Kart belgisi we CVV hiç haçan saklanmaýar.
- SMS/email kody hyzmat birikdirilýänçä hakyky saýtda öçük.

## 5. SERWER
- Talap: Türkmenistanda we Türkiýede VPN-siz, soň Russiýada hem.
- 1-nji: Hostinger VPS, KVM 1, United Kingdom, 1 aý, Ubuntu 24.04.
  30.12.2026 bahasy 10,79 $, soň aýda 19,49 $ + salgyt. 30 gün pul yzyna.
  Subut: shazadalogistics.com şol ýerde, TM-de VPN-siz açyldy.
  Ol serwer ping-e jogap bermeýär: saýty brauzerde barlamaly.
- 2-nji: Leaseweb Frankfurt. Hat ugradyldy, emaile jogap garaşylýar.
- Bolmaýar: IHC (rus belgisi gerek), Namecheap (VPS diňe ABŞ-da),
  Render (TM-de VPN gerek, uklaýar), synalan 3 türk hostingi.
- Pul takmynan 14.01.2027 gelýär. Tertip: 1 aý al -> auto-renewal öçür ->
  synag sahypasyny TM-de VPN-siz aç -> dükany göçür -> iň soňunda domen.
- Domen: romexshop.com (entek alynmady).

## 6. INDIKI IŞLER
- Häzir: harytlary girizmek, synag sargydy, Kurslar bölümini barlamak.
- Soň: domen, HTTPS, SMS/email hyzmaty, Google bilen girmek,
  gizlinlik düzgüni, Google Play (25 $).
