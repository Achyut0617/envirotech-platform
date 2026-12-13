# Deploying

Two ways, both free. You can run both at once (they would use separate databases).

## Option A: Render + Neon + Cloudflare R2 (no server to look after)

1. **Neon** (https://neon.tech): create a project → copy the *pooled* connection string (for `DATABASE_URL`, add `&connection_limit=5`) and the *direct* one (for `DIRECT_URL`).
2. **Cloudflare R2**: create a bucket `envirotech-files` → *Manage R2 API tokens* → token with Object Read & Write on that bucket. Note the endpoint `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, access key id and secret.
3. **Render**: New → **Blueprint** → choose this GitHub repo. Render reads `render.yaml` and asks for each `sync: false` value (see [ENVIRONMENT.md](ENVIRONMENT.md)).
4. After the first deploy, open the web URL and sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`. Change the password under *Account*.

From then on: push to `main` → GitHub Actions runs CI → Render deploys automatically **only if CI passed**.

Free-plan notes:
- The API sleeps after ~15 minutes idle. The first request then takes about 30–60 seconds; the web app shows "server is starting" and retries on its own. A free uptime monitor (e.g. UptimeRobot pinging `/api/health` every 10 minutes) keeps it awake during office hours.
- The web site proxies `/api` to the API service, so cookies are first-party. If you rename the API service, update the rewrite URL in `render.yaml`.
- Fallback if Render's rewrite ever does not forward cookies: set `VITE_API_URL=https://envirotech-api.onrender.com/api` on the web service, and on the API `COOKIE_SAMESITE=none` and `CORS_ORIGINS=<web URL>`.

## Option B: Oracle Cloud Always Free VM (always on, full nginx)

1. Create an Always Free **Ampere A1** instance with Ubuntu 22.04/24.04. In its VCN *Security List*, add ingress rules for TCP 80 and 443.
2. Point a domain (or a free subdomain, e.g. from DuckDNS) at the VM's public IP.
3. SSH in and run `deploy/vm/setup.sh` (installs Docker, opens the firewall, adds swap, clones the repo, generates secrets).
4. Edit `/opt/envirotech/.env`: `DOMAIN`, `LETSENCRYPT_EMAIL`, `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (and `STORAGE_DRIVER=s3` + `S3_*` to keep files in R2).
5. Make the two container images public once (GitHub → your profile → Packages → each package → Package settings → Change visibility), or run `docker login ghcr.io` on the VM.
6. `./deploy/vm/init-ssl.sh && ./deploy/vm/deploy.sh`

Automatic deploys: in the GitHub repo, *Settings → Secrets and variables → Actions*:
- Variables: `VM_HOST` (the IP or domain), optionally `VM_USER` (default `ubuntu`)
- Secret: `VM_SSH_KEY` (a private key whose public half is in the VM's `~/.ssh/authorized_keys`)

Every push to `main` then builds images, pushes them to GHCR, and runs `deploy.sh` on the VM: new API containers start, become healthy, then old ones stop. No downtime.

Also running on the VM: nightly `pg_dump` backups in `/opt/envirotech/backups` (14 days), and certificate renewal. Copy backups off the machine regularly (e.g. `rclone` to R2).

## Scaling

| Direction | How | Where |
|---|---|---|
| More API containers (horizontal) | `API_REPLICAS=4` in `.env` then `deploy.sh`, or `docker compose up -d --scale api=4` | VM / Docker |
| More processes per container (vertical) | `WEB_CONCURRENCY=auto` (one per CPU core) | VM, paid Render plans |
| Bigger machine (vertical) | raise `deploy.resources.limits` in `docker-compose.yml`; pick a larger VM/plan | anywhere |
| More Render instances | Render dashboard → Scaling (paid plans) | Render |

Why this works: the API keeps nothing in memory between requests (JWT sign-in, files in R2, flags cached for ≤10 s, background jobs guarded by a database lock), so any copy can answer any request. nginx re-resolves the API's DNS name every 10 seconds and sends each request to the least-busy copy, retrying on another copy if one fails.

Database connections: total = replicas × workers × `connection_limit`. Keep that under your database's limit (Neon free ≈ 100 through the pooler).

## Rollback
- Render: *Deploys* tab → pick an earlier deploy → *Rollback*.
- VM: `IMAGE_TAG=<older git sha> ./deploy/vm/deploy.sh` (every image is tagged with its commit).
