# Deploying

Two ways, both free. You can run both at once (they would use separate databases).

## Option A: Render (no server to look after)

One free Docker web service runs the API **and** serves the web app (root `Dockerfile`), so
the browser talks to a single address and sign-in cookies are first-party everywhere.

1. Render → New → **Blueprint** → choose this repo. `render.yaml` creates the service and a free Postgres, and links them.
2. Fill in the asked-for values (see [ENVIRONMENT.md](ENVIRONMENT.md)): at least `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (10+ characters), `APP_URL`.
3. Open the service URL, sign in, change the password under *Account*.

From then on: push to `main` → GitHub Actions runs CI → Render deploys **only if CI passed**.

### Files: switch to Cloudflare R2
Render's disk is wiped on every deploy, so uploaded files only survive in R2:
create a bucket + an API token (Object Read & Write on that bucket), then set on the service
`STORAGE_DRIVER=s3`, `S3_ENDPOINT=https://<ACCOUNT_ID>.r2.cloudflarestorage.com`, `S3_BUCKET`,
`S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.

### Database: move to Neon before the free Render database expires
Render's free Postgres expires 30 days after creation. Neon's free plan does not expire:
1. Create a Neon project; copy the *pooled* URL (add `&connection_limit=5`) and the *direct* URL.
2. Copy the data: `pg_dump "<render external url>" -Fc -f et.dump` then `pg_restore -d "<neon direct url>" --no-owner et.dump`.
3. On the Render service set `DATABASE_URL` (pooled) and `DIRECT_URL` (direct). It redeploys by itself.

### Free-plan notes
- The service sleeps after ~15 minutes idle; the first request then takes 30–60 s and the web app shows "server is starting" and retries. A free uptime monitor (e.g. UptimeRobot on `/api/health` every 10 min) keeps it awake.
- nginx is not used on Render (Render's own proxy handles HTTPS); the nginx setup below is for the VM.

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
