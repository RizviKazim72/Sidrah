/**
 * @file trackRoutes.ts
 * @description Routes for uploading MP3s, listing/filtering audio tracks,
 * renaming tracks, moving tracks between playlists/folders, updating cover art,
 * and saving/editing lyrics (Arabic, Transliteration, Translation, Plain Text).
 */

import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { ENV } from '../config/env';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { uploadAudio, uploadCover } from '../middleware/upload';
import { Playlist, SidraCategory } from '../models/Playlist';
import { isAllowedCategory, UNCATEGORIZED } from '../models/Category';
import { Track } from '../models/Track';
import { Folder } from '../models/Folder';
import { getAudioDurationSeconds } from '../services/converterService';
import { deleteStoredFile, persistUploadedFile } from '../services/storageService';

const router = Router();

/**
 * GET /api/tracks
 * Lists tracks for the authenticated user, with optional filters:
 * `?playlistId=...&folderId=...&category=...&q=...`
 */
router.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { playlistId, folderId, category, q } = req.query as {
      playlistId?: string;
      folderId?: string;
      category?: string;
      q?: string;
    };

    const filter: Record<string, unknown> = { userId: req.userId, deletedAt: null };
    if (playlistId) filter.playlistId = playlistId;
    if (folderId) filter.folderId = folderId;
    if (category && category !== 'All') {
      filter.category = category === UNCATEGORIZED ? { $in: [UNCATEGORIZED, '', null] } : category;
    }
    if (q && q.trim()) {
      const regex = new RegExp(q.trim(), 'i');
      filter.$or = [{ title: regex }, { reciter: regex }];
    }

    const tracks = await Track.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ tracks });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load tracks.', details: String(error) });
  }
});

/**
 * POST /api/tracks/upload
 * Uploads an MP3 (or supported audio file) from the user's phone or computer.
 */
router.post(
  '/upload',
  requireAuth,
  uploadAudio.single('audio'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Audio file is required.' });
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
        res.status(400).json({ error: 'Category not found.' });
        return;
      }
      if (playlistId && !await Playlist.exists({ _id: playlistId, userId: req.userId })) {
        fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Playlist not found.' }); return;
      }
      if (folderId) {
        const folder = await Folder.findOne({ _id: folderId, userId: req.userId }).lean();
        if (!folder || (folder.playlistId?.toString() || '') !== (playlistId || '')
          || (!folder.playlistId && folder.category !== category)) {
          fs.unlinkSync(req.file.path);
          res.status(400).json({ error: 'Folder does not belong to this collection.' }); return;
        }
      }

      const defaultTitle = path.parse(req.file.originalname).name;
      const durationSeconds = await getAudioDurationSeconds(req.file.path);

      // Prevent duplicate audio entries for the same user (same file size & duration)
      const existing = await Track.findOne({
        userId: req.userId,
        deletedAt: null,
        fileSizeBytes: req.file.size,
        durationSeconds,
      });

      if (existing) {
        let placed = false;
        if (fs.existsSync(req.file.path)) {
          fs.unlinkSync(req.file.path);
        }
        if ((playlistId || folderId) && !existing.playlistId && !existing.folderId) {
          existing.playlistId = (playlistId || null) as unknown as typeof existing.playlistId;
          existing.folderId = (folderId || null) as unknown as typeof existing.folderId;
          if (category) existing.category = category;
          await existing.save();
          placed = true;
        }
        res.status(200).json({ track: existing, duplicate: true, placed });
        return;
      }

      const audioUrl = await persistUploadedFile(
        req.file.path,
        'audio',
        req.file.filename,
        req.file.mimetype
      );

      const track = await Track.create({
        userId: req.userId,
        playlistId: playlistId || null,
        folderId: folderId || null,
        title: title?.trim() || defaultTitle,
        reciter: reciter?.trim() || '',
        category: category || UNCATEGORIZED,
        audioUrl,
        fileName: req.file.filename,
        durationSeconds,
        fileSizeBytes: req.file.size,
        sourceType: 'upload',
      });

      res.status(201).json({ track });
    } catch (error) {
      res.status(500).json({ error: 'Failed to upload track.', details: String(error) });
    }
  }
);

/**
 * PATCH /api/tracks/:id
 * Renames a track, updates its reciter/category, or moves it to another playlist/folder.
 */
router.patch('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { title, reciter, category, playlistId, folderId } = req.body as {
      title?: string;
      reciter?: string;
      category?: Exclude<SidraCategory, 'Mixed'>;
      playlistId?: string | null;
      folderId?: string | null;
    };

    const updates: Record<string, unknown> = {};
    if (category && !await isAllowedCategory(req.userId, category)) {
      res.status(400).json({ error: 'Category not found.' }); return;
    }
    if (playlistId && !await Playlist.exists({ _id: playlistId, userId: req.userId })) {
      res.status(400).json({ error: 'Playlist not found.' }); return;
    }
    if (folderId) {
      const folder = await Folder.findOne({ _id: folderId, userId: req.userId }).lean();
      if (!folder || (folder.playlistId?.toString() || '') !== (playlistId || '')
        || (!folder.playlistId && folder.category !== category)) {
        res.status(400).json({ error: 'Folder does not belong to this collection.' }); return;
      }
    }
    if (title?.trim()) updates.title = title.trim();
    if (reciter !== undefined) updates.reciter = reciter.trim() || 'Unknown Reciter';
    if (category) updates.category = category;
    if (playlistId !== undefined) updates.playlistId = playlistId || null;
    if (folderId !== undefined) updates.folderId = folderId || null;

    const track = await Track.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, deletedAt: null },
      updates,
      { new: true, runValidators: true }
    );

    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    res.json({ track });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update track.', details: String(error) });
  }
});

/**
 * POST /api/tracks/:id/cover
 * Uploads or replaces a track's cover image.
 */
router.post(
  '/:id/cover',
  requireAuth,
  uploadCover.single('cover'),
  async (req: AuthRequest, res: Response) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: 'Cover image is required.' });
        return;
      }

      const coverImageUrl = await persistUploadedFile(
        req.file.path,
        'covers',
        req.file.filename,
        req.file.mimetype
      );
      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, userId: req.userId, deletedAt: null },
        { coverImageUrl },
        { new: true }
      );

      if (!track) {
        res.status(404).json({ error: 'Track not found.' });
        return;
      }

      res.json({ track });
    } catch (error) {
      res.status(500).json({ error: 'Failed to upload track cover.', details: String(error) });
    }
  }
);

/**
 * PUT /api/tracks/:id/lyrics
 * Saves or updates lyrics/text (Arabic, Transliteration, Translation, Plain Text) for a track.
 */
router.put('/:id/lyrics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const { arabic, transliteration, translation, plainText } = req.body as {
      arabic?: string;
      transliteration?: string;
      translation?: string;
      plainText?: string;
    };

    const track = await Track.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, deletedAt: null },
      {
        $set: {
          lyrics: {
            arabic: arabic ?? '',
            transliteration: transliteration ?? '',
            translation: translation ?? '',
            plainText: plainText ?? '',
          },
        },
      },
      { new: true }
    );

    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    res.json({ track });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update lyrics.', details: String(error) });
  }
});

/**
 * DELETE /api/tracks/:id
 * Moves audio to Trash, keeping its file available for restoration.
 */
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const track = await Track.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, deletedAt: null },
      { deletedAt: new Date() }, { new: true }
    );
    if (!track) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete track.', details: String(error) });
  }
});

router.get('/trash', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const tracks = await Track.find({ userId: req.userId, deletedAt: { $ne: null } }).sort({ deletedAt: -1 }).lean();
    res.json({ tracks });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load Trash.', details: String(error) });
  }
});

router.post('/trash/:id/restore', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const track = await Track.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId, deletedAt: { $ne: null } },
      { deletedAt: null }, { new: true }
    );
    if (!track) { res.status(404).json({ error: 'Trash item not found.' }); return; }
    res.json({ track });
  } catch (error) {
    res.status(500).json({ error: 'Failed to restore audio.', details: String(error) });
  }
});

router.delete('/trash/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const track = await Track.findOneAndDelete({ _id: req.params.id, userId: req.userId, deletedAt: { $ne: null } });
    if (!track) { res.status(404).json({ error: 'Trash item not found.' }); return; }
    try {
      await deleteStoredFile(track.audioUrl);
      await deleteStoredFile(track.coverImageUrl);
    } catch (error) { console.error('Could not remove unused media files', error); }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to permanently delete audio.', details: String(error) });
  }
});

export default router;
