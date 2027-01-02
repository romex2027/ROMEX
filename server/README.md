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

## VPS-e goýmak (Ubuntu 24.04, root)
1. GitHub-dan diňe okaýan açar: `ssh-keygen -q -t ed25519 -N '' -C romex-server -f /root/.ssh/romex && cat /root/.ssh/romex.pub`. Çykan setiri GitHub → ammar → Settings → Deploy keys → Add deploy key ýerine goýuň (**Allow write access** belgisiz).
2. Kod: `git clone -c core.sshCommand="ssh -i /root/.ssh/romex -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new" git@github.com:romex2027/ROMEX.git /opt/romex`
3. Gurmak: `bash /opt/romex/server/deploy/install.sh DOMEN` (Node.js, nginx, HTTPS, firewall, awtomat açylyş).
4. Admin paroly: `romex-admin`
5. Render/Supabase-däki maglumaty geçirmek: ilki Render-de serwisi saklaň (Suspend), soň `romex-import`. Serwerde eýýäm hasap ýa-da sargyt bar bolsa durýar. Hemmeler täzeden girmeli bolýar.

Täzelemek: `romex-update` (GitHub-daky main). Täze kod açylmasa, öňki koda özi gaýdýar. Domeni üýtgetmek: `install.sh TÄZE-DOMEN`.
Ýazgylar: `journalctl -u romex -n 50`. Maglumat: `/var/lib/romex`.

## Tizlik we goragy barada
- `tools/build-client.js` uly suratlary sahypadan çykaryp, `public/a/` bukjasyna goýýar. Sahypany täzeläniňizde `public/` bukjasyny DOLY göçüriň (diňe `index.html` däl).
- Internet kesilip gaýtadan iberilen sargyt iki gezek ýazylmaýar (`X-Rid`).
- **Telefonyň ekranyna gelýän bildiriş (push)** — `push.js`. Daşarky hyzmat ýa-da töleg gerek däl, brauzerleriň öz bildiriş serwerleri ulanylýar.
  - Açar `ROMEX_DATA/vapid.json` ilkinji açylyşda özi döreýär. Ony GitHub-a goýmaň we pozmaň: pozulsa, her kim bildirişi täzeden açmaly bolýar. Ätiýaçlyk nusga alnanda bu faýly hem alyň.
  - Diňe `https://` salgyda işleýär (we `localhost`). Serwer `fcm.googleapis.com`, `*.push.apple.com`, `updates.push.services.mozilla.com`, `*.notify.windows.com` salgylaryna çykyp bilmeli.
  - Bildirişleriň sözleri `push-text.json`: ony `tools/build-client.js` sahypadaky sözlükden döredýär. Sahypa täzelense, serweri hem gaýtadan açyň.
  - iPhone-da diňe sahypa «Home Screen-e goş» edilenden soň işleýär (iOS 16.4+).

## SMS kody (registrasiýa we parol dikeltmek)
Häzir öçük. Ýakmak üçin `ROMEX_DATA` bukjasynda `sms.json` faýlyny döretmeli (diňe `romex` ulanyjysy okap bilsin: `chmod 600`) we serweri täzeden açmaly. Açary hiç haçan GitHub-a goýmaň. Mysal:

    {
      "url": "https://api.HYZMAT.com/send",
      "headers": {"Authorization": "Bearer AÇAR"},
      "json": {"to": "{to}", "text": "{text}"},
      "prefix": ["993"],
      "perDay": 200,
      "backup": {"url": "https://ikinji-hyzmat.com/send", "form": {"phone": "{num}", "msg": "{text}"}}
    }

- `{to}` = +993..., `{num}` = 993..., `{text}` = hat. JSON ýerine `"form": {...}` hem bolýar. Hyzmat ýalňyşlykda-da HTTP 200 berýän bolsa `"okText"` goýuň.
- `prefix`: haýsy ýurtlara SMS gidýär. Beýleki belgiler registrasiýadan geçip bilmeýär; öň hasaby bar bolsa parol dikeltmek admine haýyş bolup gidýär. `perDay`: günde iň köp SMS (puly goramak üçin).
- `{"test": true}`: SMS gitmeýär, kod serweriň ýazgysyna çykýar. Hakyky saýtda ulanmaň.
- Synag: `node tools/test-sms.js +993XXXXXXXX`
- `backup` hökman däl. Bar bolsa 2-nji SMS şol hyzmatdan gidýär, biri işlemese beýlekisi synanyşylýar.
- Düzgün: 6 san, 30 minut, 8 synanyşyk, bir belgä 24 sagatda 3 SMS (registrasiýa we parol aýratyn), aralary 1 we 3 minut. Gaýtadan iberilende şol bir kod gidýär, şonuň üçin gijä galan SMS hem işleýär. Bu hasap ýatda saklanýar, serwer täzeden açylanda nollanýar.
- Ýakylanda gizlinlik syýasatyna «telefon belgisi SMS hyzmatyna iberilýär» diýen setiri goşmaly.

## Email kody (email bilen registrasiýa we parol dikeltmek)
Häzir öçük. Ýakmak üçin `ROMEX_DATA` bukjasynda `mail.json` döretmeli (`chmod 600`) we serweri täzeden açmaly. Açary hiç haçan GitHub-a goýmaň. Mysal (salgyny we meýdan atlaryny hyzmatyň resminamasyndan barlaň):

    {
      "url": "https://api.HYZMAT.com/emails",
      "headers": {"Authorization": "Bearer AÇAR"},
      "json": {"from": "ROMEX <kod@DOMEN>", "to": ["{to}"], "subject": "{subject}", "text": "{text}", "html": "{html}"},
      "perDay": 100
    }

- `perDay`: günde iň köp hat. Hyzmatyň mugt çäginden ýokary goýmaň.
- Domen hyzmatda tassyklanmaly (SPF, DKIM), ýogsam hatlar spama düşýär.
- `{"test": true}`: hat gitmeýär, kod serweriň ýazgysyna çykýar. Hakyky saýtda ulanmaň.
- Synag: `node tools/test-mail.js adyňyz@gmail.com`
- Düzgün SMS-däki ýaly: 6 san, 30 minut, 8 synanyşyk, bir emaile 24 sagatda 3 hat.
- Email bilen hasap açanda telefon hem ýazylan bolsa we SMS ýanyk bolsa, telefon soňra SMS bilen aýratyn tassyklanýar.
- Ýakylanda gizlinlik syýasatyna «email salgysy hat iberýän hyzmata iberilýär» diýen setiri goşmaly.

## Ätiýaçlyk nusgasy
`/var/lib/romex` bukjasynyň hemmesini (`db.json`, `u/` suratlar, `backup/`) her gün başga ýere göçüriň, meselem başga serwere ýa-da bulut ammaryna. Serweriň öz içindäki ätiýaçlyk nusgasy, serweriň özi ýitse, kömek etmez.

## Entek ýok (indiki tapgyrlar)
- Google bilen girmek. Öçürilen.
- Maglumat bazasy häzir bir JSON faýl. Birnäçe müň sargyda çenli ýeterlik. Has köp bolsa PostgreSQL-e geçmeli.

## Mugt synag serweri: Render + Supabase
Diňe 5–10 adam bilen synag üçin. 15 minut giren bolmasa serwer uklaýar, soňky ilkinji açylyş 1 minut töweregi çekýär. Söwda başlanda hemişelik serwere geçmeli.

1. **Supabase**: täze taslama → SQL Editor → `deploy/supabase.sql` ýazgysyny goýuň → Run.
2. **Render**: New → Blueprint → şu GitHub ammary (`render.yaml` sazlamalary özi goýýar).
3. Render-iň soran üç gizlin sazlamasy:
   - `SUPABASE_URL`: `https://xxxx.supabase.co`
   - `SUPABASE_KEY`: gizlin açar (`sb_secret_...`). Publishable/anon açar kabul edilmeýär.
   - `ROMEX_ADMIN_PASSWORD`: admin paroly, iň az 10 simwol.

`ROMEX_NOINDEX=1` sahypany Google gözleginden gizleýär. Hakyky domene geçilende şony aýyryň.

Gizlin zatlary hiç haçan GitHub-a ýazmaň. Maglumat `romex_kv` tablisasynda (`db`), soňky 14 günüň nusgasy `bk-...` setirlerinde, suratlar Storage-iň ýapyk `romex` bukjasynda. Bir maglumat bilen diňe bir serwer işläp bilýär: täzesi açylanda könesi özi ýapylýar.
