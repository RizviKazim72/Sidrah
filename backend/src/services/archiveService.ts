import { Types } from 'mongoose';
import fs from 'fs/promises';
import path from 'path';
import { ENV } from '../config/env';
import { Category, UNCATEGORIZED } from '../models/Category';
import { Folder } from '../models/Folder';
import { Playlist } from '../models/Playlist';
import { Track } from '../models/Track';
import { TrashItem, ITrashItem } from '../models/TrashItem';
import { deleteStoredFile } from './storageService';

export async function archiveItem(userId: string, kind: ITrashItem['kind'], id: string) {
  // Read through the selected model before changing any references.
  const doc = kind === 'category' ? await Category.findOne({ _id: id, userId }).lean()
    : kind === 'playlist' ? await Playlist.findOne({ _id: id, userId }).lean()
    : await Folder.findOne({ _id: id, userId }).lean();
  if (!doc) return false;
  const name = 'name' in doc ? doc.name : doc.title;
  let folders: unknown[] = [];
  let placements: unknown[] = [];
  if (kind === 'category') {
    const [tracks, playlists, rootFolders] = await Promise.all([
      Track.find({ userId, category: name }).select('_id').lean(),
      Playlist.find({ userId, category: name }).select('_id').lean(),
      Folder.find({ userId, category: name, playlistId: null }).select('_id').lean(),
    ]);
    placements = [tracks, playlists, rootFolders];
  } else if (kind === 'playlist') {
    const [children, tracks] = await Promise.all([
      Folder.find({ userId, playlistId: id }).lean(),
      Track.find({ userId, playlistId: id }).select('_id folderId').lean(),
    ]);
    folders = children; placements = tracks;
  } else {
    placements = await Track.find({ userId, folderId: id }).select('_id').lean();
  }
  await TrashItem.create({ userId, kind, name, payload: { doc, folders, placements } });
  if (kind === 'category') {
    await Promise.all([
      Track.updateMany({ userId, category: name }, { category: UNCATEGORIZED }),
      Playlist.updateMany({ userId, category: name }, { category: UNCATEGORIZED }),
      Folder.updateMany({ userId, category: name, playlistId: null }, { category: UNCATEGORIZED }),
    ]);
    await Category.deleteOne({ _id: id, userId });
  } else if (kind === 'playlist') {
    await Promise.all([
      Folder.deleteMany({ userId, playlistId: id }),
      Track.updateMany({ userId, playlistId: id }, { playlistId: null, folderId: null }),
    ]);
    await Playlist.deleteOne({ _id: id, userId });
  } else {
    await Track.updateMany({ userId, folderId: id }, { folderId: null });
    await Folder.deleteOne({ _id: id, userId });
  }
  return true;
}

export async function restoreItem(userId: string, id: string) {
  const item = await TrashItem.findOne({ _id: id, userId }).lean();
  if (!item) return 'missing';
  const doc = item.payload.doc as { _id: Types.ObjectId; name?: string; nameKey?: string; category?: string; playlistId?: Types.ObjectId | null };
  const folders = item.payload.folders as { _id: Types.ObjectId }[];
  if (item.kind === 'category') {
    if (await Category.exists({ userId, nameKey: doc.nameKey })) return 'conflict';
    await Category.create(doc);
    const [tracks, playlists, rootFolders] = item.payload.placements as { _id: Types.ObjectId }[][];
    await Promise.all([
      Track.updateMany({ userId, _id: { $in: tracks.map((t) => t._id) }, category: UNCATEGORIZED }, { category: doc.name }),
      Playlist.updateMany({ userId, _id: { $in: playlists.map((p) => p._id) }, category: UNCATEGORIZED }, { category: doc.name }),
      Folder.updateMany({ userId, _id: { $in: rootFolders.map((f) => f._id) }, category: UNCATEGORIZED }, { category: doc.name }),
    ]);
  } else if (item.kind === 'playlist') {
    if (doc.category && !['Mixed', UNCATEGORIZED].includes(doc.category) && !await Category.exists({ userId, name: doc.category })) {
      doc.category = UNCATEGORIZED;
    }
    await Playlist.create(doc);
    if (folders.length) await Folder.insertMany(folders);
    const tracks = item.payload.placements as { _id: Types.ObjectId; folderId?: Types.ObjectId | null }[];
    for (const track of tracks) {
      await Track.updateOne({ _id: track._id, userId, playlistId: null, folderId: null },
        { playlistId: doc._id, folderId: track.folderId ?? null });
    }
  } else {
    if (doc.playlistId && !await Playlist.exists({ _id: doc.playlistId, userId })) return 'parent_missing';
    if (!doc.playlistId && doc.category && doc.category !== UNCATEGORIZED && !await Category.exists({ userId, name: doc.category })) {
      doc.category = UNCATEGORIZED;
    }
    await Folder.create(doc);
    const tracks = item.payload.placements as { _id: Types.ObjectId }[];
    await Track.updateMany({ userId, _id: { $in: tracks.map((t) => t._id) }, folderId: null },
      { folderId: doc._id, playlistId: doc.playlistId ?? null });
  }
  await TrashItem.deleteOne({ _id: item._id, userId });
  return 'restored';
}

export async function purgeItem(userId: string, id: string) {
  const item = await TrashItem.findOneAndDelete({ _id: id, userId }).lean();
  if (!item) return false;
  const doc = item.payload.doc as { coverImageUrl?: string };
  const folders = item.payload.folders as { coverImageUrl?: string }[];
  const urls = new Set([doc?.coverImageUrl, ...folders.map((f) => f.coverImageUrl)]);
  for (const url of urls) {
    if (!url) continue;
    try {
      const [tracks, playlists, activeFolders, archives] = await Promise.all([
        Track.exists({ coverImageUrl: url }),
        Playlist.exists({ coverImageUrl: url }),
        Folder.exists({ coverImageUrl: url }),
        TrashItem.exists({ $or: [{ 'payload.doc.coverImageUrl': url }, { 'payload.folders.coverImageUrl': url }] }),
      ]);
      if (!tracks && !playlists && !activeFolders && !archives) {
        await deleteStoredFile(url);
      }
    } catch (error) { console.error('Could not remove unused cover', error); }
  }
  return true;
}
