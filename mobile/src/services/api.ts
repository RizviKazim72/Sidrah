/**
 * @file api.ts
 * @description Centralized API client for communicating with the SIDRA Node.js + Express backend.
 * Manages the configurable server base URL, JWT token persistence, JSON requests,
 * and multipart form-data uploads for MP3s, MP4s, and cover images.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import {
  ArchivedItem,
  Category,
  Folder,
  PickedFile,
  Playlist,
  PlaylistCategory,
  SidraCategory,
  SkipInterval,
  Track,
  TrackLyrics,
  UserProfile,
} from '../types/sidra';

const TOKEN_KEY = '@sidra_auth_token';
const BASE_URL_KEY = '@sidra_api_base_url';

// Android Emulator maps host localhost to 10.0.2.2
const DEFAULT_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, '') ||
  (Platform.OS === 'android' ? 'http://10.0.2.2:5000' : 'http://localhost:5000');

let cachedToken: string | null = null;
let cachedBaseUrl: string = DEFAULT_BASE_URL;

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function initApiConfig(): Promise<{ token: string | null; baseUrl: string }> {
  const [token, savedUrl] = await Promise.all([
    AsyncStorage.getItem(TOKEN_KEY),
    AsyncStorage.getItem(BASE_URL_KEY),
  ]);
  cachedToken = token;
  if (savedUrl) cachedBaseUrl = savedUrl.replace(/\/+$/, '');
  return { token: cachedToken, baseUrl: cachedBaseUrl };
}

export function getApiBaseUrl(): string {
  return cachedBaseUrl;
}

export async function setApiBaseUrl(url: string): Promise<void> {
  const normalized = url.trim().replace(/\/+$/, '');
  let parsed: URL;
  try { parsed = new URL(normalized); }
  catch { throw new Error('Enter a valid server URL, including http:// or https://.'); }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Use an HTTP or HTTPS server URL without credentials, query or fragments.');
  }
  await AsyncStorage.setItem(BASE_URL_KEY, normalized);
  cachedBaseUrl = normalized;
}

export async function setAuthToken(token: string | null): Promise<void> {
  cachedToken = token;
  if (token) {
    await AsyncStorage.setItem(TOKEN_KEY, token);
  } else {
    await AsyncStorage.removeItem(TOKEN_KEY);
  }
}

/**
 * Resolves a relative `/uploads/...` path from the backend into a full playable/displayable URL.
 */
export function resolveMediaUrl(relativeOrFullUrl?: string): string {
  if (!relativeOrFullUrl) return '';
  if (relativeOrFullUrl.startsWith('http://') || relativeOrFullUrl.startsWith('https://')) {
    return relativeOrFullUrl;
  }
  return `${cachedBaseUrl}${relativeOrFullUrl.startsWith('/') ? '' : '/'}${relativeOrFullUrl}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };

  if (cachedToken) {
    headers.Authorization = `Bearer ${cachedToken}`;
  }

  if (options.body instanceof FormData) {
    // Use XMLHttpRequest for FormData on React Native to avoid fetch FormDataPart errors on Android
    return new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open(options.method || 'POST', `${cachedBaseUrl}${path}`);
      xhr.timeout = 10 * 60 * 1000;
      if (cachedToken) {
        xhr.setRequestHeader('Authorization', `Bearer ${cachedToken}`);
      }
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data as T);
          } else {
            reject(new ApiError(data.error || data.details || `Request failed (${xhr.status})`, xhr.status));
          }
        } catch {
          reject(new Error(`Request failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error('Network request failed. Check backend URL and Wi-Fi.'));
      xhr.ontimeout = () => reject(new Error('Upload timed out. Check your connection and try again.'));
      xhr.send(options.body as FormData);
    });
  }

  if (!headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), path.startsWith('/api/convert/') ? 600000 : 30000);
  try {
    const response = await fetch(`${cachedBaseUrl}${path}`, { ...options, headers, signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const msg = data.details ? `${data.error || 'Error'}: ${data.details}` : data.error;
      throw new ApiError(msg || `Request failed (${response.status})`, response.status);
    }
    return data as T;
  } catch (err) {
    if (controller.signal.aborted) throw new Error('Request timed out. Please try again.');
    if (err instanceof ApiError) throw err;
    throw new Error('Network request failed. Check your connection and server URL.');
  } finally {
    clearTimeout(timeout);
  }
}

function inferMimeType(file: PickedFile): string {
  if (file.mimeType && file.mimeType.includes('/')) return file.mimeType;
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.mp3')) return 'audio/mpeg';
  if (lower.endsWith('.m4a')) return 'audio/mp4';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.mp4')) return 'video/mp4';
  return 'application/octet-stream';
}

function appendFileToForm(form: FormData, fieldName: string, file: PickedFile): void {
  // React Native FormData expects { uri, name, type }
  form.append(fieldName, {
    uri: file.uri,
    name: file.name,
    type: inferMimeType(file),
  } as unknown as Blob);
}

export const sidraApi = {
  getCategories: () => request<{ categories: Category[] }>('/api/categories'),
  createCategory: (payload: Pick<Category, 'name' | 'icon' | 'gradient' | 'customColors'>) =>
    request<{ category: Category }>('/api/categories', { method: 'POST', body: JSON.stringify(payload) }),
  updateCategory: (id: string, payload: Pick<Category, 'name' | 'icon' | 'gradient' | 'customColors'>) =>
    request<{ category: Category }>('/api/categories/' + id, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteCategory: (id: string) =>
    request<{ success: boolean }>('/api/categories/' + id, { method: 'DELETE' }),
  getCategoryFolders: (id: string) => request<{ folders: Folder[] }>('/api/categories/' + id + '/folders'),
  createCategoryFolder: (id: string, name: string) =>
    request<{ folder: Folder }>('/api/categories/' + id + '/folders', { method: 'POST', body: JSON.stringify({ name }) }),
  // --- Auth & Profile ---
  phoneAuth: (phone: string, displayName?: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/phone', {
      method: 'POST',
      body: JSON.stringify({ phone, displayName }),
    }),

  googleAuth: (payload: {
    googleId: string;
    email: string;
    displayName?: string;
    avatarUrl?: string;
  }) =>
    request<{ token: string; user: UserProfile }>('/api/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  emailRegister: (email: string, password: string, displayName?: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }),

  emailLogin: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  getMe: () => request<{ user: UserProfile }>('/api/auth/me'),

  updateProfile: (payload: { displayName?: string; preferredSkipSeconds?: SkipInterval }) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadAvatar: (file: PickedFile) => {
    const form = new FormData();
    appendFileToForm(form, 'avatar', file);
    return request<{ user: UserProfile }>('/api/auth/avatar', {
      method: 'POST',
      body: form,
    });
  },

  // --- Playlists & Folders ---
  getPlaylists: () => request<{ playlists: Playlist[] }>('/api/playlists'),

  createPlaylist: (payload: {
    title: string;
    description?: string;
    category?: PlaylistCategory;
    cover?: PickedFile;
  }) => {
    const form = new FormData();
    form.append('title', payload.title);
    if (payload.description) form.append('description', payload.description);
    if (payload.category) form.append('category', payload.category);
    if (payload.cover) appendFileToForm(form, 'cover', payload.cover);
    return request<{ playlist: Playlist }>('/api/playlists', {
      method: 'POST',
      body: form,
    });
  },

  getPlaylistDetails: (id: string) =>
    request<{ playlist: Playlist; folders: Folder[]; tracks: Track[] }>(`/api/playlists/${id}`),

  updatePlaylist: (
    id: string,
    payload: { title?: string; description?: string; category?: PlaylistCategory; cover?: PickedFile }
  ) => {
    const form = new FormData();
    if (payload.title) form.append('title', payload.title);
    if (payload.description !== undefined) form.append('description', payload.description);
    if (payload.category) form.append('category', payload.category);
    if (payload.cover) appendFileToForm(form, 'cover', payload.cover);
    return request<{ playlist: Playlist }>(`/api/playlists/${id}`, {
      method: 'PATCH',
      body: form,
    });
  },

  deletePlaylist: (id: string) =>
    request<{ success: boolean }>(`/api/playlists/${id}`, { method: 'DELETE' }),

  createFolder: (playlistId: string, payload: { name: string; cover?: PickedFile }) => {
    const form = new FormData();
    form.append('name', payload.name);
    if (payload.cover) appendFileToForm(form, 'cover', payload.cover);
    return request<{ folder: Folder }>(`/api/playlists/${playlistId}/folders`, {
      method: 'POST',
      body: form,
    });
  },

  updateFolder: (folderId: string, payload: { name?: string; cover?: PickedFile }) => {
    const form = new FormData();
    if (payload.name) form.append('name', payload.name);
    if (payload.cover) appendFileToForm(form, 'cover', payload.cover);
    return request<{ folder: Folder }>(`/api/playlists/folders/${folderId}`, {
      method: 'PATCH',
      body: form,
    });
  },

  deleteFolder: (folderId: string) =>
    request<{ success: boolean }>(`/api/playlists/folders/${folderId}`, { method: 'DELETE' }),

  // --- Tracks & Lyrics ---
  getTracks: (params?: {
    playlistId?: string;
    folderId?: string;
    category?: string;
    q?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.playlistId) query.set('playlistId', params.playlistId);
    if (params?.folderId) query.set('folderId', params.folderId);
    if (params?.category) query.set('category', params.category);
    if (params?.q) query.set('q', params.q);
    const qs = query.toString();
    return request<{ tracks: Track[] }>(`/api/tracks${qs ? `?${qs}` : ''}`);
  },

  uploadTrack: (payload: {
    audio: PickedFile;
    title?: string;
    reciter?: string;
    category: SidraCategory;
    playlistId?: string;
    folderId?: string;
  }) => {
    const form = new FormData();
    appendFileToForm(form, 'audio', payload.audio);
    if (payload.title) form.append('title', payload.title);
    if (payload.reciter) form.append('reciter', payload.reciter);
    form.append('category', payload.category);
    if (payload.playlistId) form.append('playlistId', payload.playlistId);
    if (payload.folderId) form.append('folderId', payload.folderId);
    return request<{ track: Track; duplicate?: boolean; placed?: boolean }>('/api/tracks/upload', {
      method: 'POST',
      body: form,
    });
  },

  updateTrack: (
    trackId: string,
    payload: {
      title?: string;
      reciter?: string;
      category?: SidraCategory;
      playlistId?: string | null;
      folderId?: string | null;
    }
  ) =>
    request<{ track: Track }>(`/api/tracks/${trackId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  uploadTrackCover: (trackId: string, cover: PickedFile) => {
    const form = new FormData();
    appendFileToForm(form, 'cover', cover);
    return request<{ track: Track }>(`/api/tracks/${trackId}/cover`, {
      method: 'POST',
      body: form,
    });
  },

  updateTrackLyrics: (trackId: string, lyrics: Partial<TrackLyrics>) =>
    request<{ track: Track }>(`/api/tracks/${trackId}/lyrics`, {
      method: 'PUT',
      body: JSON.stringify(lyrics),
    }),

  deleteTrack: (trackId: string) =>
    request<{ success: boolean }>(`/api/tracks/${trackId}`, { method: 'DELETE' }),
  getTrash: () => request<{ tracks: Track[] }>('/api/tracks/trash'),
  restoreTrack: (id: string) => request<{ track: Track }>(`/api/tracks/trash/${id}/restore`, { method: 'POST' }),
  permanentlyDeleteTrack: (id: string) => request<{ success: boolean }>(`/api/tracks/trash/${id}`, { method: 'DELETE' }),
  getArchivedItems: () => request<{ items: ArchivedItem[] }>('/api/trash'),
  restoreArchivedItem: (id: string) => request<{ success: boolean }>(`/api/trash/${id}/restore`, { method: 'POST' }),
  deleteArchivedItem: (id: string) => request<{ success: boolean }>(`/api/trash/${id}`, { method: 'DELETE' }),

  // --- 1-Click MP4 to MP3 Converter ---
  convertSocialUrl: (payload: {
    url: string;
    title?: string;
    reciter?: string;
    category: SidraCategory;
    playlistId?: string;
    folderId?: string;
  }) =>
    request<{ track: Track }>('/api/convert/url', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  convertLocalMp4: (payload: {
    video: PickedFile;
    title?: string;
    reciter?: string;
    category: SidraCategory;
    playlistId?: string;
    folderId?: string;
  }) => {
    const form = new FormData();
    appendFileToForm(form, 'video', payload.video);
    if (payload.title) form.append('title', payload.title);
    if (payload.reciter) form.append('reciter', payload.reciter);
    form.append('category', payload.category);
    if (payload.playlistId) form.append('playlistId', payload.playlistId);
    if (payload.folderId) form.append('folderId', payload.folderId);
    return request<{ track: Track }>('/api/convert/file', {
      method: 'POST',
      body: form,
    });
  },
};
