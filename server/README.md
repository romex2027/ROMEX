# ROMEX serweri

Saýtyň hakyky serweri. Ähli maglumat (ulanyjylar, sargytlar, harytlar, çat, gapjyk) şu ýerde saklanýar we hemme müşderi bir maglumaty görýär.

## Näme edildi
- Brauzerdäki synag serweriniň 53 amalynyň hemmesi serwere geçirildi. Logika şol bir: `core.js`.
- Parollar açyk saklanmaýar (scrypt). Köne açyk parollar ilkinji girişde özi hash-a öwrülýär.
- Admin paroly sahypanyň kodundan aýryldy. Ol diňe serwerde, hash görnüşinde saklanýar (`tools/set-admin.js`).
- Girmek üçin howpsuz cookie (HttpOnly). Admin sessiýasy 24 sagat, müşderi sessiýasy 180 gün.
- Parol saýlamaga garşy çäk: admin üçin 15 minutda 5 synanyşyk, giriş üçin 10.
- Suratlar maglumat bazasyna ýazylmaýar. Olar `data/u/` bukjasyna aýry faýl bolup düşýär, şonuň üçin saýt ýeňil açylýar.
- Her üýtgetmeden soň maglumat diske ygtybarly ýazylýar (ýarym ýazylan faýl galmaýar).
- Sahypa gysylyp iberilýär (brotli/gzip). ETag arkaly telefon özündäki nusgany ulanýar: üýtgemedik bolsa serwer 304 jogap berýär, üýtgän bolsa täzesini iberýär.
- Müşderide çykan ýalňyşlyklar `errlog` arkaly ýazylýar we admin panelde görünýär (Kurslar → Ýalňyşlyklar). Şahsy maglumat aýrylýar, iň köp 60 görnüş saklanýar.
- Her gün `data/backup/` bukjasyna ätiýaçlyk nusgasy alynýar. Soňky 30 gün saklanýar.

## Kompýuterde synap görmek
    node tools/build-client.js      # ../src/app.html → public/index.html
    node tools/set-admin.js         # admin parolyny goý
    HOST=0.0.0.0 node server.js     # http://localhost:8080

Dizaýn üýtgedilende `src/app.html` täzelenýär. Soňra `node tools/build-client.js` işledilýär we serwer täzeden açylýar.

## VPS-e goýmak (Ubuntu)
1. Node.js 20+ we nginx gurnaň: `sudo apt install nginx`, Node.js-i bolsa nodesource-dan gurnaň.
2. Ulanyjy we bukjalar döretmek:
   `sudo useradd -r -s /usr/sbin/nologin romex && sudo mkdir -p /opt/romex /var/lib/romex && sudo chown romex /var/lib/romex`
3. `server` bukjasyny `/opt/romex/server` ýerine göçüriň we `node tools/build-client.js` işlediň.
4. Admin paroly: `sudo -u romex ROMEX_DATA=/var/lib/romex node tools/set-admin.js`
5. `deploy/romex.service` faýlyny `/etc/systemd/system/` bukjasyna göçüriň, soňra işlediň:
   `sudo systemctl enable --now romex`
6. `deploy/nginx.conf` faýlyny goýuň (domeni üýtgediň). HTTPS üçin: `sudo certbot --nginx -d DOMEN`
7. Barlag: `curl https://DOMEN/health` → `{"ok":1}`

## Ätiýaçlyk nusgasy
`/var/lib/romex` bukjasynyň hemmesini (`db.json`, `u/` suratlar, `backup/`) her gün başga ýere göçüriň, meselem başga serwere ýa-da bulut ammaryna. Serweriň öz içindäki ätiýaçlyk nusgasy, serweriň özi ýitse, kömek etmez.

## Entek ýok (indiki tapgyrlar)
- SMS bilen parol dikeltmek. Häzir müşderi haýyş iberýär, admin täze parol berýär.
- Telefona push-bildiriş. Häzir sahypa açyk wagty her 30 sekuntda täzelenýär.
- Google bilen girmek. Öçürilen.
- Maglumat bazasy häzir bir JSON faýl. Birnäçe müň sargyda çenli ýeterlik. Has köp bolsa PostgreSQL-e geçmeli.
