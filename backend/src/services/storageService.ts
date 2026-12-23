/**
 * @file storageService.ts
 * @description Media storage abstraction for SIDRA (سِدْرَة).
 * Uses Cloudinary in production when CLOUDINARY_* env vars are configured
 * (no credit card required, 25 GB free), and falls back to local `uploads/` disk during local dev.
 */

import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import { ENV } from '../config/env';

type MediaFolder = 'audio' | 'covers';

let configured = false;

export function isCloudStorageEnabled(): boolean {
  const { CLOUD_NAME, API_KEY, API_SECRET } = ENV.CLOUDINARY;
  return Boolean(CLOUD_NAME && API_KEY && API_SECRET);
}

function ensureCloudinaryConfigured(): void {
  if (configured) return;
  cloudinary.config({
    cloud_name: ENV.CLOUDINARY.CLOUD_NAME,
    api_key: ENV.CLOUDINARY.API_KEY,
    api_secret: ENV.CLOUDINARY.API_SECRET,
    secure: true,
  });
  configured = true;
}

/**
 * Persists a file that was written locally (by Multer or ffmpeg/yt-dlp).
 * When Cloudinary is configured, uploads it to Cloudinary, removes the local temp file,
 * and returns the HTTPS CDN URL. Otherwise keeps the local file and returns `/uploads/...`.
 */
export async function persistUploadedFile(
  localFilePath: string,
  folder: MediaFolder,
  filename: string,
  _contentType?: string
): Promise<string> {
  if (!isCloudStorageEnabled()) {
    return `/uploads/${folder}/${filename}`;
  }

  ensureCloudinaryConfigured();
  const publicId = path.parse(filename).name;
  const resourceType = folder === 'audio' ? 'video' : 'image';

  const result = await cloudinary.uploader.upload(localFilePath, {
    folder: `sidra/${folder}`,
    public_id: publicId,
    resource_type: resourceType,
    overwrite: true,
  });

  // Remove local temp file once safely stored in Cloudinary
  try {
    if (fs.existsSync(localFilePath)) {
      fs.unlinkSync(localFilePath);
    }
  } catch (err) {
    console.warn('Could not remove local temp file after Cloudinary upload:', err);
  }

  return result.secure_url;
}

/**
 * Deletes a previously stored media file from Cloudinary or local disk.
 */
export async function deleteStoredFile(fileUrl?: string | null): Promise<void> {
  if (!fileUrl) return;

  if (isCloudStorageEnabled() && fileUrl.includes('res.cloudinary.com/')) {
    ensureCloudinaryConfigured();
    const isVideo = fileUrl.includes('/video/upload/');
    const marker = '/upload/';
    const idx = fileUrl.indexOf(marker);
    if (idx !== -1) {
      // Strip optional version prefix (e.g. v1700000000/) and file extension to get public_id
      const afterUpload = fileUrl.slice(idx + marker.length).replace(/^v\d+\//, '');
      const publicId = afterUpload.replace(/\.[^.]+$/, '');
      await cloudinary.uploader.destroy(publicId, {
        resource_type: isVideo ? 'video' : 'image',
      });
    }
    return;
  }

  if (fileUrl.startsWith('/uploads/')) {
    const relative = fileUrl.replace(/^\/uploads\//, '');
    const targetPath = path.join(ENV.PATHS.UPLOADS_DIR, relative);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  }
}
