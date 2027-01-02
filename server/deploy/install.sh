#!/bin/bash
# ROMEX serwerini gurýar we täzeleýär (Ubuntu 24.04, root). Näçe gezek işletseň hem zyýany ýok.
#   Ilkinji gezek:  bash /opt/romex/server/deploy/install.sh DOMEN
#   Soň täzelemek:  romex-update
# Maglumat /var/lib/romex bukjasynda, bu ýazgy ony hiç haçan pozmaýar.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
APP=/opt/romex; DATA=/var/lib/romex; CONF=/etc/romex; NV=22; ORIG="${*:-}"
say() { printf '\n\033[1;32m== %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31mYALNYS: %s\033[0m\n' "$*" >&2; exit 1; }
trap 'printf "\n\033[1;31mYALNYS: %s-nji setirde durdy. Ekranyn suratyny ugrat.\033[0m\n" "$LINENO" >&2' ERR
[ "$(id -u)" = 0 ] || die "root gerek"
mkdir -p "$CONF"
D="${1:-$(cat "$CONF/domain" 2>/dev/null || true)}"; D="${D,,}"; D="${D#www.}"
[[ "$D" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ && ! "$D" =~ ^[0-9.]+$ ]] || die "domeni yaz, meselem: install.sh romexshop.com"

IPS=" $(hostname -I) "
here() { local a; a=$(getent ahostsv4 "$1" | awk 'NR==1{print $1}') || true; [ -n "$a" ] && { [[ "$IPS" == *" $a "* ]] || [[ "$a" == 127.* && "$1" == "$(hostname -f 2>/dev/null)" ]]; }; }
P=$(cat "$CONF/domain" 2>/dev/null || true)
# isleyan domeni, tazesi baglanmanka ocurme
if [ -n "$P" ] && [ "$P" != "$D" ] && ! here "$D"; then die "$D entek su serwere baglanmady (DNS: A @ -> $(echo $IPS | awk '{print $1}')). $P onkusi yaly isleyar"; fi

OLD="${ROMEX_OLD:-$(git -C "$APP" rev-parse HEAD)}"
if [ -z "${ROMEX_OLD:-}" ]; then
  say "Kod tazelenyar"
  git -C "$APP" fetch -q origin main
  git -C "$APP" reset -q --hard origin/main
  ROMEX_OLD="$OLD" exec bash "$APP/server/deploy/install.sh" $ORIG # ýazgynyň özi hem täzelenen bolup biler
fi

say "Gerekli programmalar"
A="apt-get -q -y -o DPkg::Lock::Timeout=300"
need=(); for p in nginx certbot python3-certbot-nginx ufw unattended-upgrades curl xz-utils; do dpkg -s "$p" >/dev/null 2>&1 || need+=("$p"); done
if [ ${#need[@]} -gt 0 ]; then $A update >/dev/null; $A install "${need[@]}" >/dev/null; fi

# Node.js: resmi sahypadan, barlag jemi (sha256) bilen
NF=$(curl -fsSL "https://nodejs.org/dist/latest-v$NV.x/SHASUMS256.txt" | grep -E "node-v[0-9.]+-linux-x64\.tar\.xz$" || true)
if [ -n "$NF" ]; then
  N="${NF##* }"; V="${N#node-}"; V="${V%%-*}"
  if [ "$(/opt/node/bin/node -v 2>/dev/null || true)" != "$V" ]; then
    T=$(mktemp -d); (cd "$T"; curl -fsSLO "https://nodejs.org/dist/$V/$N"; echo "$NF" | sha256sum -c --quiet; mkdir n; tar -xJf "$N" -C n --strip-components=1)
    rm -rf /opt/node.old; [ ! -d /opt/node ] || mv /opt/node /opt/node.old; mv "$T/n" /opt/node; chmod 755 /opt/node; rm -rf "$T"
  fi
fi
[ -x /opt/node/bin/node ] || die "Node.js yuklenmedi"
echo "Node.js $(/opt/node/bin/node -v)"

say "Ulanyjy we bukjalar"
id romex >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin romex
install -d -o romex -g romex -m 700 "$DATA"
echo "$D" > "$CONF/domain"
# Hostinger-in wagtlayyn ady bilen synagda Google gozleginde cykmasyn
if [[ "$D" == *.hstgr.cloud ]]; then echo "ROMEX_NOINDEX=1" > "$CONF/env"; else : > "$CONF/env"; fi

cat > /usr/local/bin/romex-update <<'U'
#!/bin/bash
exec bash /opt/romex/server/deploy/install.sh
U
cat > /usr/local/bin/romex-admin <<'U'
#!/bin/bash
cd /opt/romex/server && exec runuser -u romex -- env ROMEX_DATA=/var/lib/romex /opt/node/bin/node tools/set-admin.js
U
cat > /usr/local/bin/romex-import <<'U'
#!/bin/bash
# Render/Supabase-daky maglumaty su serwere gecirmek
systemctl stop romex; cd /opt/romex/server
runuser -u romex -- env ROMEX_DATA=/var/lib/romex /opt/node/bin/node tools/from-supabase.js "$@"; r=$?
systemctl start romex; exit $r
U
chmod 755 /usr/local/bin/romex-{update,admin,import}

run() { # sahypany yygna, serweri ac, isleyanini barla
  /opt/node/bin/node "$APP/server/tools/build-client.js" || return 1
  install -m 644 "$APP/server/deploy/romex.service" /etc/systemd/system/romex.service
  systemctl daemon-reload; systemctl enable -q romex; systemctl restart romex || return 1
  for _ in $(seq 30); do curl -fs -m 3 http://127.0.0.1:8080/health >/dev/null && return 0; sleep 1; done
  return 1
}
say "Dukan acylyar"
if ! run; then
  journalctl -u romex -n 15 --no-pager || true
  NEW=$(git -C "$APP" rev-parse HEAD)
  [ "$OLD" != "$NEW" ] || die "serwer acylmady. Yokarky yazgynyn suratyny ugrat"
  say "Taze kod islemedi, onki koda gaydylyar"
  git -C "$APP" reset -q --hard "$OLD"; run || die "onki kod hem acylmady"
  die "taze kod islemedi, onki kod bilen isleyar"
fi
echo "Serwer isleyar"

say "Gorag (firewall)"
ufw allow OpenSSH >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw --force enable >/dev/null
echo "Acyk: 22, 80, 443"

say "Domen: $D"
S=/etc/nginx/sites-available/romex
if ! grep -q "server_name $D " "$S" 2>/dev/null; then
  sed "s/romex\.example/$D/g" "$APP/server/deploy/nginx.conf" > "$S"
fi
[ -e /proc/net/if_inet6 ] || sed -i '/\[::\]/d' "$S" # IPv6 yok serwer
ln -sf "$S" /etc/nginx/sites-enabled/romex
nginx -t -q; systemctl reload nginx

if here "$D"; then
  L=(-d "$D"); if here "www.$D"; then L+=(-d "www.$D"); fi
  certbot --nginx -n -q --agree-tos --register-unsafely-without-email --redirect --keep-until-expiring --expand --cert-name "$D" "${L[@]}"
  sed -i 's/listen 443 ssl;/listen 443 ssl http2;/; s/listen \[::\]:443 ssl ipv6only=on;/listen [::]:443 ssl http2 ipv6only=on;/' "$S"
  nginx -t -q; systemctl reload nginx
  OKS=1
else
  OKS=0
fi

if [ "$OKS" = 1 ]; then
  say "TAYYAR: https://$D"
else
  say "Serwer tayyar, yone $D entek su serwere baglanmady"
  echo "Domenin DNS yazgysy: A  @  ->  $(echo $IPS | awk '{print $1}')   (www ucin hem sol)"
  echo "Baglanandan son yaz: romex-update"
fi
[ -f "$DATA/admin.json" ] || echo "Admin parolyny goymak ucin yaz: romex-admin"
