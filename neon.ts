import { defineConfig } from "@neon/config/v1";

// Postgres only (always provisioned). The app has its own sign-in (JWT + bcrypt), so Neon Auth
// stays off. Files go to S3-compatible storage (Cloudflare R2) via STORAGE_DRIVER=s3.
export default defineConfig({});
