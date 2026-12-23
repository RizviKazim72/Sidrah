/**
 * @file env.ts
 * @description Loads environment variables from `.env`, provides typed defaults,
 * and ensures local upload directories (audio, covers, temp) exist on startup.
 */

import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';

const ROOT_DIR = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const UPLOADS_DIR = path.join(ROOT_DIR, 'uploads');

export const ENV = {
  IS_PRODUCTION: process.env.NODE_ENV === 'production',
  ENABLE_DEMO_AUTH: process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEMO_AUTH === 'true',
  CORS_ORIGINS: (process.env.CORS_ORIGINS || '').split(',').map((value) => value.trim()).filter(Boolean),
  PORT: Number(process.env.PORT) || 5000,
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || 'sidra_dev_jwt_secret_change_in_prod',
  GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || '',
  PUBLIC_BASE_URL: (process.env.PUBLIC_BASE_URL || 'http://localhost:5000').replace(/\/+$/, ''),
  CLOUDINARY: {
    CLOUD_NAME: process.env.CLOUDINARY_CLOUD_NAME || '',
    API_KEY: process.env.CLOUDINARY_API_KEY || '',
    API_SECRET: process.env.CLOUDINARY_API_SECRET || '',
  },
  PATHS: {
    UPLOADS_DIR,
    AUDIO_DIR: path.join(UPLOADS_DIR, 'audio'),
    COVERS_DIR: path.join(UPLOADS_DIR, 'covers'),
    TEMP_DIR: path.join(UPLOADS_DIR, 'temp'),
  },
};

export function validateEnvironment(): void {
  if (!ENV.IS_PRODUCTION) return;
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
      process.env.JWT_SECRET === 'sidra_dev_jwt_secret_change_in_prod') {
    throw new Error('Production requires a unique JWT_SECRET of at least 32 characters.');
  }
  if (!ENV.MONGODB_URI) throw new Error('Production requires MONGODB_URI.');
}

/**
 * Creates required local upload folders if they do not already exist.
 * Keeping media on local disk preserves the 512 MB MongoDB Atlas free-tier quota
 * strictly for metadata, playlists, folders, and lyrics.
 */
export function ensureUploadDirectories(): void {
  Object.values(ENV.PATHS).forEach((dirPath) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  });
}
