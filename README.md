# ROMEX ОНЛАЙН МАГАЗИН: serwer paketi

Bu paket hakyky saýt üçin: ähli müşderiler öz telefonlaryndan girip, sargyt edip, ýoluny yzarlap bilýärler. Siz admin hökmünde ählisini bir ýerden dolandyrýarsyňyz.

## 1. Paketde näme bar

| Faýl | Näme edýär |
|---|---|
| `server.js` | Serwer: giriş, sargytlar, statuslar, töleg hasaplary, bildirişler |
| `index.html` | Müşderi we admin sahypasy (TM, RU, EN, TR dilleri) |
| `sw.js`, `manifest.json`, `icon-*.png` | Telefon bildirişi we «programma ýaly goşmak» üçin |
| `env-example.txt` | Sazlamalar nusgasy (`.env` diýip göçüriň) |
| `data/romex.db` | Maglumat bazasy (serwer birinji gezek işleýände döreýär) |

## 2. Kompýuterde synag etmek

Node.js 20 ýa-da ondan täzesi gerek (nodejs.org).

```
cd romex
npm install
cp env-example.txt .env
```

`.env` faýlyny açyp **ADMIN_PASSWORD** ýazyň (azyndan 8 belgi), **COOKIE_SECURE=0** goýuň. Soň:

```
npm start
```

Brauzerde http://localhost:3000 açyň. «Admin» bölüminde `.env`-däki paroly ýazyp giriň.

## 3. Hakyky serwere goýmak (Ubuntu VPS)

1. **Serwer we domen**. Ubuntu 22.04 ýa-da 24.04 VPS alyň. Domen (meselem `romex.example.com`) serwere görkeziň (DNS-de A ýazgysy).
2. **Node.js gurmak**:
   ```
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs build-essential
   ```
3. **Faýllary ýüklemek** (`node_modules` we `.env`-siz):
   ```
   scp -r romex user@SERVER_IP:/opt/romex
   ssh user@SERVER_IP
   cd /opt/romex && npm install --omit=dev
   ```
4. **Sazlamalar**: `cp env-example.txt .env`, soň `nano .env`. `ADMIN_PASSWORD` ýazyň we **COOKIE_SECURE=1** goýuň. Soň `chmod 600 .env`.
5. **Hemişe işlemegi** (pm2):
   ```
   sudo npm i -g pm2
   pm2 start server.js --name romex
   pm2 save && pm2 startup
   ```
6. **Nginx**: `sudo apt install -y nginx`, soň `/etc/nginx/sites-available/romex` faýlyna:
   ```
   server {
     server_name romex.example.com;
     client_max_body_size 2m;
     location / {
       proxy_pass http://127.0.0.1:3000;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $remote_addr;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```
   Soň: `sudo ln -s /etc/nginx/sites-available/romex /etc/nginx/sites-enabled/ && sudo nginx -t && sudo systemctl reload nginx`
7. **HTTPS** (hökman gerek):
   ```
   sudo apt install -y certbot python3-certbot-nginx
   sudo certbot --nginx -d romex.example.com
   ```
8. **Barlag**: Türkmenistanda bir telefonda, VPN-siz, adaty internet bilen sahypany açyp görüň. Açylmasa, başga hosting ýa-da başga ýurtdaky serwer synap görmeli bolar.

## 4. Telefona bildiriş (push)

Ilki açarlary alyň:

```
npx web-push generate-vapid-keys
```

Çykan iki açary `.env`-e **VAPID_PUBLIC** we **VAPID_PRIVATE** hökmünde, **VAPID_EMAIL** hökmünde öz poçtaňyzy ýazyň. Soň `pm2 restart romex`.

Müşderi 🔔 bölümini açyp, «Telefona bildirişi aç» düwmesine basýar. iPhone-da ilki Safari-de «Paýlaş → Home Screen-e goş» etmeli, soň şol nyşandan açyp bildirişi açmaly (iOS 16.4 ýa-da täze).
Bildirişde diňe «Täze bildiriş» ýazylýar, doly mazmuny programmada görünýär.

## 5. Maglumatlary goramak (backup)

Hemme zat `data/romex.db` faýlynda. Her gün nusga alyň:

```
sudo apt install -y sqlite3
sqlite3 /opt/romex/data/romex.db ".backup '/opt/backup/romex-$(date +%F).db'"
```

Muny `crontab -e` bilen her gün awtomat ediň we nusgalary başga ýerde hem saklaň.

## 6. Howpsuzlyk we çäkler (dogry maglumat)

Bar bolan goranyşlar: parollar bcrypt bilen saklanýar; admin paroly diňe `.env`-de; giriş synanyşyklary çäklendirilen; müşderi diňe öz sargytlaryny görýär (serwer barlaýar); baha hasaplamasy serwerde edilýär.

**Heniz ýok bolan zatlar**:

- Unudylan paroly dikeltmek ýok.
- Bank tölegi ýok. Müşderiler bank programmasy arkaly töleýär, admin «Töledi» diýip belleýär. Kart bilen sahypanyň içinde töletmek üçin bank (meselem Halkbank-yň internet acquiring hyzmaty) bilen şertnama gerek.
- Suratlar maglumat bazasynda saklanýar. Kiçi iş üçin ýeterlik, sargyt köp bolanda aýry saklaýjy gerek bolar.
- Push bildirişi hakyky telefonda barlanmadyk (paketi taýýarlanda synag edip bilmedim). Ilkinji gezek özüňiz iki telefonda barlaň.
- Müşderileriň telefon belgisi saklanýar. Şahsy maglumat barada Türkmenistanyň talaplaryny hukukçydan barlaň.
- Serwer ýykylsa ýa-da ýalňyşlyk bolsa: `pm2 logs romex`.

## 7. Programmist üçin gysga mazmun

Node.js, Express 5, SQLite (better-sqlite3), bcryptjs, web-push. Frontend: bir faýl, gurnama gerek däl.
API: `GET /api/state`, `POST /api/register|login|admin|logout|read|order|cancel|accept|save|step|bulk|rates|push`. Ähli üýtgeşmeler serwerde barlanýar, sessiýa HttpOnly kuki bilen.
