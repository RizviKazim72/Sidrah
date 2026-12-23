import { Router, Response } from 'express';
import { Types } from 'mongoose';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { Category, CATEGORY_GRADIENTS, CATEGORY_ICONS, UNCATEGORIZED } from '../models/Category';
import { Track } from '../models/Track';
import { Playlist } from '../models/Playlist';
import { Folder } from '../models/Folder';
import { User } from '../models/User';
import { archiveItem } from '../services/archiveService';

const router = Router();
const defaults = [
  ['Quran', 'book', 'lagoon'], ['Ziyarah', 'compass', 'iris'],
  ['Surah', 'scroll', 'sapphire'], ['Dua', 'heart', 'rose'],
  ['Munajaat', 'moon', 'indigo'], ['Manqabat', 'mic', 'amber'],
  ['Nauha', 'flame', 'berry'], ['Marsiya', 'music', 'forest'],
] as const;

// Seed once per account, including existing accounts. Upserts make concurrent reads safe.
async function initialize(userId: string) {
  const user = await User.findById(userId).select('categoriesInitialized').lean();
  if (!user || user.categoriesInitialized) return;
  await Category.bulkWrite(defaults.map(([name, icon, gradient]) => ({
    updateOne: {
      filter: { userId, nameKey: name.toLowerCase() },
      update: { $setOnInsert: { userId, name, nameKey: name.toLowerCase(), icon, gradient } },
      upsert: true,
    },
  })));
  await User.updateOne({ _id: userId }, { categoriesInitialized: true });
}

router.use(requireAuth);

async function folderCategory(id: string | string[], userId?: string): Promise<string | null> {
  if (typeof id !== 'string') return null;
  if (id === 'uncategorized') return UNCATEGORIZED;
  if (!Types.ObjectId.isValid(id)) return null;
  const category = await Category.findOne({ _id: id, userId }).select('name').lean();
  return category?.name ?? null;
}

router.get('/:id/folders', async (req: AuthRequest, res: Response) => {
  try {
    const category = await folderCategory(req.params.id, req.userId);
    if (!category) { res.status(404).json({ error: 'Category not found.' }); return; }
    const folders = await Folder.find({ userId: req.userId, category, playlistId: null }).sort({ createdAt: 1 }).lean();
    res.json({ folders });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load folders.', details: String(error) });
  }
});

router.post('/:id/folders', async (req: AuthRequest, res: Response) => {
  try {
    const category = await folderCategory(req.params.id, req.userId);
    if (!category) { res.status(404).json({ error: 'Category not found.' }); return; }
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name || name.length > 100) { res.status(400).json({ error: 'Enter a folder name up to 100 characters.' }); return; }
    const folder = await Folder.create({ userId: req.userId, category, playlistId: null, name });
    res.status(201).json({ folder });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create folder.', details: String(error) });
  }
});

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    await initialize(req.userId!);
    const categories = await Category.find({ userId: req.userId }).sort({ createdAt: 1, _id: 1 }).lean();
    const counts = await Track.aggregate([
      { $match: { userId: new Types.ObjectId(req.userId), deletedAt: null } },
      { $group: { _id: '$category', count: { $sum: 1 } } },
    ]);
    const countMap = new Map<string, number>();
    for (const entry of counts) {
      const name = entry._id || UNCATEGORIZED;
      countMap.set(name, (countMap.get(name) || 0) + entry.count);
    }
    const result = categories.map((c) => ({ ...c, trackCount: countMap.get(c.name) || 0 }));
    const unassigned = countMap.get(UNCATEGORIZED) || 0;
    const unassignedFolders = await Folder.countDocuments({ userId: req.userId, category: UNCATEGORIZED, playlistId: null });
    const unassignedPlaylists = await Playlist.countDocuments({ userId: req.userId, category: UNCATEGORIZED });
    res.json({ categories: unassigned || unassignedFolders || unassignedPlaylists ? [...result, {
      _id: 'uncategorized', name: UNCATEGORIZED, icon: 'music', gradient: 'forest', trackCount: unassigned,
    }] : result });
  } catch (error) {
    res.status(500).json({ error: 'Failed to load categories.', details: String(error) });
  }
});

function valid(body: { name?: string; icon?: string; gradient?: string; customColors?: unknown }) {
  return body && typeof body.name === 'string' && body.name.trim().length > 0 && body.name.trim().length <= 48
    && !['all', 'mixed', 'uncategorized'].includes(body.name.trim().toLowerCase())
    && CATEGORY_ICONS.includes(body.icon as typeof CATEGORY_ICONS[number])
    && CATEGORY_GRADIENTS.includes(body.gradient as typeof CATEGORY_GRADIENTS[number])
    && (body.customColors === undefined || (Array.isArray(body.customColors)
      && (body.customColors.length === 0 || (body.customColors.length === 2
        && body.customColors.every((c: unknown) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))))));
}

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    if (!valid(req.body)) { res.status(400).json({ error: 'Enter a valid name, icon and gradient.' }); return; }
    const name = req.body.name.trim();
    const category = await Category.create({ userId: req.userId, name, nameKey: name.toLowerCase(), icon: req.body.icon, gradient: req.body.gradient, customColors: req.body.customColors || [] });
    res.status(201).json({ category: { ...category.toObject(), trackCount: 0 } });
  } catch (error) {
    res.status((error as { code?: number }).code === 11000 ? 409 : 500).json({ error: 'Could not create category. The name may already exist.' });
  }
});

router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!valid(req.body)) { res.status(400).json({ error: 'Enter a valid name, icon and gradient.' }); return; }
    const old = await Category.findOne({ _id: req.params.id, userId: req.userId });
    if (!old) { res.status(404).json({ error: 'Category not found.' }); return; }
    const name = req.body.name.trim();
    const previous = old.name;
    old.name = name;
    old.nameKey = name.toLowerCase();
    old.icon = req.body.icon;
    old.gradient = req.body.gradient;
    old.customColors = req.body.customColors || [];
    await old.save();
    if (previous !== name) await Promise.all([
      Track.updateMany({ userId: req.userId, category: previous }, { category: name }),
      Playlist.updateMany({ userId: req.userId, category: previous }, { category: name }),
      Folder.updateMany({ userId: req.userId, category: previous, playlistId: null }, { category: name }),
    ]);
    res.json({ category: old });
  } catch (error) {
    res.status((error as { code?: number }).code === 11000 ? 409 : 500).json({ error: 'Could not update category. The name may already exist.' });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!await archiveItem(req.userId!, 'category', req.params.id as string)) {
      res.status(404).json({ error: 'Category not found.' }); return;
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to move category to Trash.', details: String(error) });
  }
});
export default router;
