/**
 * @file sidra.ts
 * @description Core TypeScript interfaces and domain constants for the SIDRA (سِدْرَة) app.
 */

export const SIDRA_CATEGORIES = [
  'Quran',
  'Ziyarah',
  'Surah',
  'Dua',
  'Munajaat',
  'Manqabat',
  'Nauha',
  'Marsiya',
] as const;

export type SidraCategory = string;
export type PlaylistCategory = string;
export const CATEGORY_ICONS = ['book', 'compass', 'scroll', 'heart', 'moon', 'mic', 'flame', 'music', 'sparkles', 'star', 'headphones', 'flower'] as const;
export const CATEGORY_GRADIENTS = ['lagoon', 'iris', 'sapphire', 'rose', 'indigo', 'amber', 'berry', 'forest'] as const;
export interface Category {
  _id: string;
  name: string;
  icon: typeof CATEGORY_ICONS[number];
  gradient: typeof CATEGORY_GRADIENTS[number];
  customColors?: string[];
  trackCount: number;
}
export type SkipInterval = 5 | 10 | 15;
export type LoopMode = 'off' | 'one' | 'all';

export interface UserProfile {
  _id: string;
  displayName: string;
  email?: string;
  phone?: string;
  authProvider: 'phone' | 'google' | 'email';
  avatarUrl?: string;
  preferredSkipSeconds: SkipInterval;
}

export interface Playlist {
  _id: string;
  title: string;
  description: string;
  category: PlaylistCategory;
  coverImageUrl: string;
  trackCount?: number;
  folderCount?: number;
  createdAt?: string;
}

export interface Folder {
  _id: string;
  playlistId?: string | null;
  category?: string;
  parentFolderId?: string | null;
  name: string;
  coverImageUrl: string;
  createdAt?: string;
}

export interface TrackLyrics {
  arabic: string;
  transliteration: string;
  translation: string;
  plainText: string;
}

export interface Track {
  deletedAt?: string | null;
  _id: string;
  playlistId?: string | null;
  folderId?: string | null;
  title: string;
  reciter: string;
  category: SidraCategory;
  audioUrl: string;
  fileName: string;
  coverImageUrl: string;
  durationSeconds: number;
  fileSizeBytes: number;
  sourceType: 'upload' | 'mp4-file' | 'social-url';
  sourceUrl?: string;
  lyrics: TrackLyrics;
  createdAt?: string;
}
export interface ArchivedItem {
  _id: string;
  kind: 'category' | 'playlist' | 'folder';
  name: string;
  deletedAt: string;
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string;
}
