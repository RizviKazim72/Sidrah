/**
 * @file Track.ts
 * @description Mongoose schema for audio tracks in SIDRA.
 * Stores metadata, playlist/folder placement, local audio file URL,
 * cover art, source type (upload or MP4-to-MP3 conversion), and structured lyrics
 * (Arabic script, Transliteration, Translation, or Plain Text).
 */

import mongoose, { Document, Schema, Types } from 'mongoose';

export interface ITrackLyrics {
  arabic: string;
  transliteration: string;
  translation: string;
  plainText: string;
}

export interface ITrack extends Document {
  deletedAt?: Date | null;
  userId: Types.ObjectId;
  playlistId?: Types.ObjectId | null;
  folderId?: Types.ObjectId | null;
  title: string;
  reciter: string;
  category: string;
  audioUrl: string;
  fileName: string;
  coverImageUrl: string;
  durationSeconds: number;
  fileSizeBytes: number;
  sourceType: 'upload' | 'mp4-file' | 'social-url';
  sourceUrl?: string;
  lyrics: ITrackLyrics;
  createdAt: Date;
  updatedAt: Date;
}

const TrackSchema = new Schema<ITrack>(
  {
    deletedAt: { type: Date, default: null, index: true },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    playlistId: {
      type: Schema.Types.ObjectId,
      ref: 'Playlist',
      default: null,
      index: true,
    },
    folderId: {
      type: Schema.Types.ObjectId,
      ref: 'Folder',
      default: null,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    reciter: {
      type: String,
      trim: true,
      default: 'Unknown Reciter',
    },
    category: {
      type: String,
      default: 'Uncategorized',
    },
    audioUrl: {
      type: String,
      required: true,
    },
    fileName: {
      type: String,
      required: true,
    },
    coverImageUrl: {
      type: String,
      default: '',
    },
    durationSeconds: {
      type: Number,
      default: 0,
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
    },
    sourceType: {
      type: String,
      enum: ['upload', 'mp4-file', 'social-url'],
      default: 'upload',
    },
    sourceUrl: {
      type: String,
      default: '',
    },
    lyrics: {
      arabic: { type: String, default: '' },
      transliteration: { type: String, default: '' },
      translation: { type: String, default: '' },
      plainText: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

export const Track = mongoose.model<ITrack>('Track', TrackSchema);
