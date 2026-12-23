/**
 * @file upload.ts
 * @description Configures Multer disk storage for:
 * - MP3/audio files -> `uploads/audio/`
 * - Playlist, folder, track, and avatar cover images -> `uploads/covers/`
 * - Temporary MP4 video uploads prior to MP3 conversion -> `uploads/temp/`
 */

import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ENV } from '../config/env';

function createDiskStorage(destinationDir: string) {
  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, destinationDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.bin';
      cb(null, `${uuidv4()}${ext}`);
    },
  });
}

export const uploadAudio = multer({
  storage: createDiskStorage(ENV.PATHS.AUDIO_DIR),
  limits: { fileSize: 200 * 1024 * 1024 }, // 200 MB max per audio track
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.mp3', '.m4a', '.wav', '.aac', '.ogg'];
    if (allowed.includes(ext) && file.mimetype.startsWith('audio/')) {
      cb(null, true);
    } else {
      cb(new Error('Only audio files (.mp3, .m4a, .wav, .aac, .ogg) are allowed.'));
    }
  },
});

export const uploadCover = multer({
  storage: createDiskStorage(ENV.PATHS.COVERS_DIR),
  limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB max per cover image
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.jpg', '.jpeg', '.png', '.webp'];
    if (allowed.includes(ext) && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files (.jpg, .png, .webp) are allowed.'));
    }
  },
});

export const uploadVideo = multer({
  storage: createDiskStorage(ENV.PATHS.TEMP_DIR),
  limits: { fileSize: 500 * 1024 * 1024 }, // 500 MB max per MP4 video
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const allowed = ['.mp4', '.mov', '.mkv', '.webm'];
    if (allowed.includes(ext) && file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only video files (.mp4, .mov, .mkv, .webm) are allowed.'));
    }
  },
});
