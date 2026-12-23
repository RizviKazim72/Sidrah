/**
 * @file downloadHelper.ts
 * @description Downloads a track's MP3 from the SIDRA backend to the phone
 * and opens the native Save/Share sheet so the user can store it in Phone Files / Downloads.
 */

import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Track } from '../types/sidra';
import { resolveMediaUrl } from './api';

export async function saveTrackToPhone(track: Track): Promise<void> {
  const remoteUrl = resolveMediaUrl(track.audioUrl);
  const safeBaseName = track.title.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'sidra_audio';
  const targetFile = new File(Paths.cache, `${safeBaseName}.mp3`);

  if (targetFile.exists) {
    targetFile.delete();
  }

  const downloaded = await File.downloadFileAsync(remoteUrl, targetFile);
  await Sharing.shareAsync(downloaded.uri, {
    mimeType: 'audio/mpeg',
    dialogTitle: `Save "${track.title}.mp3" to Phone`,
    UTI: 'public.mp3',
  });
}
