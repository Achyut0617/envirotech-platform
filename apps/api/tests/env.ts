// Test settings, applied before the app is imported. TEST_DATABASE_URL points at a
// throwaway database (CI provides one; locally it defaults to the docker db on port 5433).
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://envirotech:envirotech@localhost:5433/envirotech_test';

Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_URL: TEST_DATABASE_URL,
  DIRECT_URL: TEST_DATABASE_URL,
  JWT_ACCESS_SECRET: 'test-access-secret-that-is-long-enough-1234567890',
  JWT_REFRESH_SECRET: 'test-refresh-secret-that-is-long-enough-1234567890',
  STORAGE_DRIVER: 'local',
  UPLOAD_DIR: './.test-uploads',
  JOBS_ENABLED: 'false',
  SMTP_HOST: '',
});
