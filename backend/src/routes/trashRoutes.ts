import { Router, Response } from 'express';
import { AuthRequest, requireAuth } from '../middleware/auth';
import { TrashItem } from '../models/TrashItem';
import { purgeItem, restoreItem } from '../services/archiveService';

const router = Router();
router.use(requireAuth);
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const items = await TrashItem.find({ userId: req.userId }).select('kind name deletedAt').sort({ deletedAt: -1 }).lean();
    res.json({ items });
  } catch (error) { res.status(500).json({ error: 'Failed to load Trash.', details: String(error) }); }
});
router.post('/:id/restore', async (req: AuthRequest, res: Response) => {
  try {
    const result = await restoreItem(req.userId!, req.params.id as string);
    if (result === 'missing') { res.status(404).json({ error: 'Trash item not found.' }); return; }
    if (result === 'conflict') { res.status(409).json({ error: 'A category with this name already exists. Rename it before restoring.' }); return; }
    if (result === 'parent_missing') { res.status(409).json({ error: 'Restore the parent playlist first.' }); return; }
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed to restore item.', details: String(error) }); }
});
router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    if (!await purgeItem(req.userId!, req.params.id as string)) { res.status(404).json({ error: 'Trash item not found.' }); return; }
    res.json({ success: true });
  } catch (error) { res.status(500).json({ error: 'Failed to permanently delete item.', details: String(error) }); }
});
export default router;
