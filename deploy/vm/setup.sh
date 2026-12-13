#!/usr/bin/env bash
# One-time setup of a fresh Ubuntu VM (Oracle Cloud Always Free works well: up to 4 ARM cores / 24 GB).
# Run as the default user:  curl -fsSL <raw url of this file> | bash   (or copy it over and run it)
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/Achyut0617/envirotech-platform.git}"
APP_DIR=/opt/envirotech

echo "==> Installing Docker"
if ! command -v docker >/dev/null; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi

echo "==> Opening ports 80 and 443 in the VM firewall"
# Oracle's Ubuntu images ship iptables rules that block everything except SSH.
# (Also add ingress rules for 80/443 in the Oracle console: VCN → Security List.)
if sudo iptables -L INPUT -n | grep -q "REJECT"; then
  sudo iptables -I INPUT 5 -p tcp --dport 80 -m state --state NEW -j ACCEPT
  sudo iptables -I INPUT 5 -p tcp --dport 443 -m state --state NEW -j ACCEPT
  sudo apt-get install -y netfilter-persistent >/dev/null && sudo netfilter-persistent save
fi
command -v ufw >/dev/null && sudo ufw status | grep -q active && sudo ufw allow 80,443/tcp || true

echo "==> Adding 2 GB swap (protects small VMs from out-of-memory crashes)"
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "==> Getting the code"
sudo mkdir -p "$APP_DIR" && sudo chown "$USER" "$APP_DIR"
[ -d "$APP_DIR/.git" ] || git clone "$REPO_URL" "$APP_DIR"

cd "$APP_DIR"
if [ ! -f .env ]; then
  cp .env.example .env
  secret() { openssl rand -hex 48; }
  sed -i "s#^JWT_ACCESS_SECRET=.*#JWT_ACCESS_SECRET=$(secret)#; s#^JWT_REFRESH_SECRET=.*#JWT_REFRESH_SECRET=$(secret)#" .env
  sed -i "s#^POSTGRES_PASSWORD=.*#POSTGRES_PASSWORD=$(openssl rand -hex 24)#; s#^NODE_ENV=.*#NODE_ENV=production#; s#^HTTP_PORT=.*#HTTP_PORT=80#" .env
  sed -i "s#^SEED_DEMO_DATA=.*#SEED_DEMO_DATA=false#; s#^COOKIE_SECURE=.*#COOKIE_SECURE=true#" .env
  echo "IMAGE_PREFIX=ghcr.io/$(echo "$REPO_URL" | sed -E 's#.*github.com[/:]([^/]+)/([^/.]+).*#\1/\2#' | tr 'A-Z' 'a-z')" >> .env
fi

cat <<EOF

Done. Next steps:
  1. Log out and back in (so your user can run docker without sudo).
  2. Edit $APP_DIR/.env and set at least: DOMAIN, LETSENCRYPT_EMAIL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD
     (and the S3_* values if you use Cloudflare R2; otherwise files stay on this VM's disk).
  3. Point your domain's DNS A record at this VM's public IP.
  4. Run:  cd $APP_DIR && ./deploy/vm/init-ssl.sh && ./deploy/vm/deploy.sh
EOF
