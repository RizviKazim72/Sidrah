/**
 * @file Playlist.ts
 * @description Mongoose schema for SIDRA playlists.
 * Playlists organize Shia Islamic audio collections (Quran, Ziyarah, Surah,
 * Dua, Munajaat, Manqabat, Nauha, Marsiya) and can contain nested Folders and Cover Images.
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

export type SidraCategory = string;

export interface IPlaylist extends Document {
  userId: Types.ObjectId;
  title: string;
  description: string;
  category: SidraCategory;
  coverImageUrl: string;
  createdAt: Date;
  updatedAt: Date;
}

const PlaylistSchema = new Schema<IPlaylist>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      default: 'Mixed',
    },
    coverImageUrl: {
      type: String,
      default: '',
    },
  },
  { timestamps: true }
);

export const Playlist = mongoose.model<IPlaylist>('Playlist', PlaylistSchema);
