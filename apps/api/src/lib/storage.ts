import fs from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Readable } from 'node:stream';
import { S3Client, PutObjectCommand, DeleteObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';

// Storage is swappable with one variable: STORAGE_DRIVER=local | s3.
// s3 works with Cloudflare R2 (free 10 GB), AWS S3, MinIO, Backblaze B2...
// With s3, files live outside the API containers, so replicas stay stateless.

export interface StoredFile {
  key: string;
}

export type Download = { kind: 'redirect'; url: string } | { kind: 'stream'; stream: Readable };

interface StorageDriver {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  download(key: string, fileName: string, contentType: string): Promise<Download>;
  ping(): Promise<void>;
}

class LocalStorage implements StorageDriver {
  private root = path.resolve(env.UPLOAD_DIR);

  private resolve(key: string) {
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, body: Buffer) {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, body);
  }

  async remove(key: string) {
    await fs.rm(this.resolve(key), { force: true });
  }

  async download(key: string): Promise<Download> {
    const full = this.resolve(key);
    await fs.access(full);
    return { kind: 'stream', stream: createReadStream(full) };
  }

  async ping() {
    await fs.mkdir(this.root, { recursive: true });
  }
}

class S3Storage implements StorageDriver {
  private client = new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY! },
    forcePathStyle: true,
  });
  private bucket = env.S3_BUCKET!;

  async put(key: string, body: Buffer, contentType: string) {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
  }

  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async download(key: string, fileName: string, contentType: string): Promise<Download> {
    // Browser downloads straight from R2 via a 5-minute signed link: no load on the API.
    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: contentType,
        ResponseContentDisposition: `inline; filename="${encodeURIComponent(fileName)}"`,
      }),
      { expiresIn: 300 },
    );
    return { kind: 'redirect', url };
  }

  async ping() {
    /* credentials are checked on first upload; keeping health checks free of R2 calls */
  }
}

export const storage: StorageDriver = env.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage();

export function makeStorageKey(originalName: string) {
  const ext = path.extname(originalName).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10);
  const day = new Date().toISOString().slice(0, 10);
  return `${day}/${crypto.randomUUID()}${ext}`;
}
