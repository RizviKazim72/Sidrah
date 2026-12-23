/**
 * @file converterRoutes.ts
 * @description 1-click MP4-to-MP3 conversion endpoints for SIDRA:
 * - POST /api/convert/file: Converts a local MP4/video file into MP3 and saves it as a Track.
 * - POST /api/convert/url: Downloads a social video URL via yt-dlp, extracts MP3, and saves it as a Track.
 */

import { Router, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { uploadVideo } from '../middleware/upload';
import { SidraCategory } from '../models/Playlist';
import { isAllowedCategory, UNCATEGORIZED } from '../models/Category';
import { Track } from '../models/Track';
import { convertLocalVideoToMp3, convertSocialUrlToMp3 } from '../services/converterService';

const router = Router();

function isSupportedVideoUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const hosts = ['youtube.com', 'youtu.be', 'instagram.com', 'x.com', 'twitter.com', 'facebook.com', 'fb.watch'];
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      hosts.some((host) => url.hostname === host || url.hostname === 'www.' + host || url.hostname === 'm.' + host);
  } catch { return false; }
}

/**
 * POST /api/convert/file
 * Converts an uploaded MP4/video file into MP3 in a single click and stores it as a Track.
 */
router.post(
  '/file',
  requireAuth,
  uploadVideo.single('video'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Please select an MP4 or video file to convert.' });
        return;
      }

      const { title, reciter, category, playlistId, folderId } = req.body as {
        title?: string;
        reciter?: string;
        category?: Exclude<SidraCategory, 'Mixed'>;
        playlistId?: string;
        folderId?: string;
      };
      if (category && !await isAllowedCategory(req.userId, category)) {
        fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Category not found.' }); return;
      }

      const conversion = await convertLocalVideoToMp3(req.file.path);
      const fallbackTitle = path.parse(req.file.originalname).name;

      const track = await Track.create({
        userId: req.userId,
        playlistId: playlistId || null,
        folderId: folderId || null,
        title: title?.trim() || fallbackTitle,
        reciter: reciter?.trim() || 'Converted Audio',
        category: category || UNCATEGORIZED,
        audioUrl: conversion.audioUrl,
        fileName: conversion.fileName,
        durationSeconds: conversion.durationSeconds,
        fileSizeBytes: conversion.fileSizeBytes,
        sourceType: 'mp4-file',
      });

      res.status(201).json({ track });
    } catch (error) {
      res.status(500).json({
        error: 'Failed to convert video file to MP3.',
        details: error instanceof Error ? error.message : String(error),
      });
    }
  }
);

/**
 * POST /api/convert/url
 * Converts any social media video URL (YouTube, Instagram, X, etc.) to MP3 in one click.
 */
router.post('/url', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { url, title, reciter, category, playlistId, folderId } = req.body as {
      url?: string;
      title?: string;
      reciter?: string;
      category?: Exclude<SidraCategory, 'Mixed'>;
      playlistId?: string;
      folderId?: string;
    };
    if (category && !await isAllowedCategory(req.userId, category)) {
      res.status(400).json({ error: 'Category not found.' }); return;
    }

    if (typeof url !== 'string' || !isSupportedVideoUrl(url.trim())) {
      res.status(400).json({ error: 'Enter an HTTPS link from YouTube, Instagram, X or Facebook.' });
      return;
    }

    const conversion = await convertSocialUrlToMp3(url.trim());

    const track = await Track.create({
      userId: req.userId,
      playlistId: playlistId || null,
      folderId: folderId || null,
      title: title?.trim() || conversion.detectedTitle || 'Converted Social Audio',
      reciter: reciter?.trim() || 'Social Import',
      category: category || UNCATEGORIZED,
      audioUrl: conversion.audioUrl,
      fileName: conversion.fileName,
      durationSeconds: conversion.durationSeconds,
      fileSizeBytes: conversion.fileSizeBytes,
      sourceType: 'social-url',
      sourceUrl: url.trim(),
    });

    res.status(201).json({ track });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to convert social video URL to MP3.',
      details: error instanceof Error ? error.message : String(error),
    });
  }
});

export default router;
