/**
 * @file playlistRoutes.ts
 * @description Routes for managing SIDRA Playlists and nested Folders inside Playlists.
 * Includes cover image uploads for both playlists and folders from gallery or computer.
 */

import { Router, Response } from 'express';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { uploadCover } from '../middleware/upload';
import { Folder } from '../models/Folder';
import { Playlist, SidraCategory } from '../models/Playlist';
import { isAllowedCategory } from '../models/Category';
import fs from 'fs';
import { Track } from '../models/Track';
import { archiveItem } from '../services/archiveService';
import { persistUploadedFile } from '../services/storageService';

const router = Router();

/**
 * GET /api/playlists
 * Lists all playlists belonging to the signed-in user along with track & folder counts.
 */
router.get('/', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const playlists = await Playlist.find({ userId: req.userId }).sort({ updatedAt: -1 }).lean();

    const enriched = await Promise.all(
      playlists.map(async (pl) => {
        const [trackCount, folderCount] = await Promise.all([
          Track.countDocuments({ userId: req.userId, playlistId: pl._id, deletedAt: null }),
          Folder.countDocuments({ userId: req.userId, playlistId: pl._id }),
        ]);
        return { ...pl, trackCount, folderCount };
      })
    );

    res.json({ playlists: enriched });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load playlists.', details: String(error) });
  }
});

/**
 * POST /api/playlists
 * Creates a new playlist with optional cover image.
 */
router.post(
  '/',
  requireAuth,
  uploadCover.single('cover'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { title, description, category } = req.body as {
        title?: string;
        description?: string;
        category?: SidraCategory;
      };

      if (!title || !title.trim()) {
        res.status(400).json({ error: 'Playlist title is required.' });
        return;
      }
      if (category && category !== 'Mixed' && !await isAllowedCategory(req.userId, category)) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Category not found.' }); return;
      }

      const coverImageUrl = req.file
        ? await persistUploadedFile(req.file.path, 'covers', req.file.filename, req.file.mimetype)
        : '';

      const playlist = await Playlist.create({
        userId: req.userId,
        title: title.trim(),
        description: description?.trim() || '',
        category: category || 'Mixed',
        coverImageUrl,
      });

      res.status(201).json({ playlist: { ...playlist.toObject(), trackCount: 0, folderCount: 0 } });
    } catch (error) {
      res.status(500).json({ error: 'Failed to create playlist.', details: String(error) });
    }
  }
);

/**
 * GET /api/playlists/:id
 * Fetches a single playlist, its folders, and its root tracks (tracks not inside a subfolder).
 */
router.get('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const playlist = await Playlist.findOne({ _id: req.params.id, userId: req.userId }).lean();
    if (!playlist) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }

    const [folders, tracks] = await Promise.all([
      Folder.find({ playlistId: playlist._id, userId: req.userId }).sort({ createdAt: 1 }).lean(),
      Track.find({ playlistId: playlist._id, userId: req.userId, deletedAt: null }).sort({ createdAt: -1 }).lean(),
    ]);

    res.json({ playlist, folders, tracks });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch playlist details.', details: String(error) });
  }
});

/**
 * PATCH /api/playlists/:id
 * Updates playlist title, description, category, or cover image.
 */
router.patch(
  '/:id',
  requireAuth,
  uploadCover.single('cover'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { title, description, category } = req.body as {
        title?: string;
        description?: string;
        category?: SidraCategory;
      };

      const updates: Record<string, unknown> = {};
      if (category && category !== 'Mixed' && !await isAllowedCategory(req.userId, category)) {
        if (req.file) fs.unlinkSync(req.file.path);
        res.status(400).json({ error: 'Category not found.' }); return;
      }
      if (title?.trim()) updates.title = title.trim();
      if (description !== undefined) updates.description = description.trim();
      if (category) updates.category = category;
      if (req.file) {
        updates.coverImageUrl = await persistUploadedFile(
          req.file.path,
          'covers',
          req.file.filename,
          req.file.mimetype
        );
      }

      const playlist = await Playlist.findOneAndUpdate(
        { _id: req.params.id, userId: req.userId },
        updates,
        { new: true }
      );

      if (!playlist) {
        res.status(404).json({ error: 'Playlist not found.' });
        return;
      }

      res.json({ playlist });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update playlist.', details: String(error) });
    }
  }
);

/**
 * DELETE /api/playlists/:id
 * Deletes a playlist and its folders (tracks are unassigned rather than lost).
 */
router.delete('/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!await archiveItem(req.userId!, 'playlist', req.params.id as string)) {
      res.status(404).json({ error: 'playlist not found.' }); return;
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to move playlist to Trash.', details: String(error) });
  }
});

/**
 * POST /api/playlists/:id/folders
 * Creates a folder inside a playlist, with optional cover image.
 */
router.post(
  '/:id/folders',
  requireAuth,
  uploadCover.single('cover'),
  async (req: AuthRequest, res: Response) => {
    try {
      const playlist = await Playlist.findOne({ _id: req.params.id, userId: req.userId });
      if (!playlist) {
        res.status(404).json({ error: 'Parent playlist not found.' });
        return;
      }

      const { name, parentFolderId } = req.body as { name?: string; parentFolderId?: string };
      if (!name || !name.trim()) {
        res.status(400).json({ error: 'Folder name is required.' });
        return;
      }

      const coverImageUrl = req.file
        ? await persistUploadedFile(req.file.path, 'covers', req.file.filename, req.file.mimetype)
        : '';

      const folder = await Folder.create({
        userId: req.userId,
        playlistId: playlist._id,
        parentFolderId: parentFolderId || null,
        name: name.trim(),
        coverImageUrl,
      });

      res.status(201).json({ folder });
    } catch (error) {
      res.status(500).json({ error: 'Failed to create folder.', details: String(error) });
    }
  }
);

/**
 * PATCH /api/playlists/folders/:folderId
 * Renames a folder or updates its cover image.
 */
router.patch(
  '/folders/:folderId',
  requireAuth,
  uploadCover.single('cover'),
  async (req: AuthRequest, res: Response) => {
    try {
      const { name } = req.body as { name?: string };
      const updates: Record<string, unknown> = {};
      if (name?.trim()) updates.name = name.trim();
      if (req.file) {
        updates.coverImageUrl = await persistUploadedFile(
          req.file.path,
          'covers',
          req.file.filename,
          req.file.mimetype
        );
      }

      const folder = await Folder.findOneAndUpdate(
        { _id: req.params.folderId, userId: req.userId },
        updates,
        { new: true }
      );

      if (!folder) {
        res.status(404).json({ error: 'Folder not found.' });
        return;
      }

      res.json({ folder });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update folder.', details: String(error) });
    }
  }
);

/**
 * DELETE /api/playlists/folders/:folderId
 * Deletes a folder and moves its tracks back to the playlist root.
 */
router.delete('/folders/:folderId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!await archiveItem(req.userId!, 'folder', req.params.folderId as string)) {
      res.status(404).json({ error: 'folder not found.' }); return;
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to move folder to Trash.', details: String(error) });
  }
});

export default router;
