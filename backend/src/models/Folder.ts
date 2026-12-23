/**
 * @file Folder.ts
 * @description Mongoose schema for Folders inside a SIDRA Playlist.
 * Allows users to group tracks inside a playlist (e.g. "Muharram 1447", "Shab-e-Qadr Duas")
 * and assign a dedicated cover image from their gallery or computer.
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IFolder extends Document {
  userId: Types.ObjectId;
  playlistId?: Types.ObjectId | null;
  category?: string;
  parentFolderId?: Types.ObjectId | null;
  name: string;
  coverImageUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

const FolderSchema = new Schema<IFolder>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    category: { type: String, default: '', index: true },
    playlistId: {
      type: Schema.Types.ObjectId,
      ref: 'Playlist',
      default: null,
      index: true,
    },
    parentFolderId: {
      type: Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    coverImageUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export const Folder = mongoose.model<IFolder>('Folder', FolderSchema);
