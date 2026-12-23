/**
 * @file converterService.ts
 * @description Provides 1-click MP4-to-MP3 conversion for:
 * 1. Local MP4 video files uploaded from the user's phone or computer (using ffmpeg-static).
 * 2. Social media video URLs (YouTube, Instagram, X, Facebook, etc.) using yt-dlp + ffmpeg-static.
 */

import { spawn } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import ffmpeg from 'fluent-ffmpeg';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ENV } from '../config/env';
import { persistUploadedFile } from './storageService';

if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}

/**
 * Resolves the bundled `yt-dlp` binary from `yt-dlp-exec` if present,
 * falling back to `yt-dlp` on the system PATH.
 */
function resolveYtDlpBinary(): string {
  const localBin = path.resolve(
    __dirname,
    '..',
    '..',
    'node_modules',
    'yt-dlp-exec',
    'bin',
    process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  );
  return fs.existsSync(localBin) ? localBin : 'yt-dlp';
}

export interface ConversionResult {
  fileName: string;
  outputPath: string;
  audioUrl: string;
  durationSeconds: number;
  fileSizeBytes: number;
  detectedTitle?: string;
}

/**
 * Probes an audio file's duration in seconds using ffprobe/ffmpeg metadata.
 */
export function getAudioDurationSeconds(filePath: string): Promise<number> {
  return new Promise((resolve) => {
    ffmpeg.ffprobe(filePath, (err, metadata) => {
      if (err || !metadata?.format?.duration) {
        resolve(0);
        return;
      }
      resolve(Math.round(metadata.format.duration));
    });
  });
}

/**
 * Converts a local MP4/video file into a high-quality 192kbps MP3 file.
 * Deletes the temporary input video file after conversion completes.
 */
export async function convertLocalVideoToMp3(inputVideoPath: string): Promise<ConversionResult> {
  const fileName = `${uuidv4()}.mp3`;
  const outputPath = path.join(ENV.PATHS.AUDIO_DIR, fileName);

  await new Promise<void>((resolve, reject) => {
    ffmpeg(inputVideoPath)
      .noVideo()
      .audioCodec('libmp3lame')
      .audioBitrate(192)
      .format('mp3')
      .on('end', () => resolve())
      .on('error', (err) => reject(err))
      .save(outputPath);
  });

  // Clean up temporary video file
  if (fs.existsSync(inputVideoPath)) {
    fs.unlinkSync(inputVideoPath);
  }

  const stats = fs.statSync(outputPath);
  const durationSeconds = await getAudioDurationSeconds(outputPath);
  const audioUrl = await persistUploadedFile(outputPath, 'audio', fileName, 'audio/mpeg');

  return {
    fileName,
    outputPath,
    audioUrl,
    durationSeconds,
    fileSizeBytes: stats.size,
  };
}

function getCookiesFilePath(): string | null {
  const raw = process.env.YT_DLP_COOKIES_BASE64?.trim();
  if (!raw) return null;
  const cookiesPath = path.join(ENV.PATHS.TEMP_DIR, 'yt-cookies.txt');
  if (!fs.existsSync(cookiesPath)) {
    fs.writeFileSync(cookiesPath, Buffer.from(raw, 'base64').toString('utf8'), 'utf8');
  }
  return cookiesPath;
}

function buildBaseYtDlpArgs(): string[] {
  const args = ['--js-runtimes', `node:${process.execPath}`, '--no-playlist'];
  const cookiesPath = getCookiesFilePath();
  if (cookiesPath) {
    args.push('--cookies', cookiesPath);
  }
  return args;
}

/**
 * Downloads audio from any social video URL via `yt-dlp` and converts it to MP3.
 * Passes the bundled `ffmpeg-static` binary path to `yt-dlp` so no separate ffmpeg
 * installation is required on the host machine.
 */
export async function convertSocialUrlToMp3(videoUrl: string): Promise<ConversionResult> {
  const id = uuidv4();
  const outputTemplate = path.join(ENV.PATHS.AUDIO_DIR, `${id}.%(ext)s`);
  const expectedFileName = `${id}.mp3`;
  const expectedOutputPath = path.join(ENV.PATHS.AUDIO_DIR, expectedFileName);

  // First fetch the title safely (best-effort)
  const detectedTitle = await fetchUrlTitle(videoUrl).catch(() => undefined);

  const args = [
    ...buildBaseYtDlpArgs(),
    '-x',
    '--audio-format',
    'mp3',
    '--audio-quality',
    '192K',
    '-o',
    outputTemplate,
  ];

  if (ffmpegPath) {
    args.push('--ffmpeg-location', path.dirname(ffmpegPath));
  }

  args.push('--', videoUrl);

  const ytDlpBin = resolveYtDlpBinary();

  await new Promise<void>((resolve, reject) => {
    const proc = spawn(ytDlpBin, args, { windowsHide: true, timeout: 300000 });
    let stderr = '';

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    proc.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ENOENT') {
        reject(
          new Error(
            'yt-dlp is not installed on the server. Install yt-dlp (e.g. `winget install yt-dlp`) to convert social URLs, or upload a local MP4 file.'
          )
        );
      } else {
        reject(err);
      }
    });

    proc.on('close', (code) => {
      if (code === 0 && fs.existsSync(expectedOutputPath)) {
        resolve();
      } else {
        const msg = stderr.trim();
        if (/Sign in to confirm|HTTP Error 429|Too Many Requests/i.test(msg)) {
          reject(
            new Error(
              'YouTube temporarily rate-limited or blocked this cloud server IP. Please use "Local MP4 File" conversion instead, or configure YT_DLP_COOKIES_BASE64 on the server.'
            )
          );
          return;
        }
        reject(new Error(msg || `yt-dlp exited with code ${code}`));
      }
    });
  });

  const stats = fs.statSync(expectedOutputPath);
  const durationSeconds = await getAudioDurationSeconds(expectedOutputPath);
  const audioUrl = await persistUploadedFile(expectedOutputPath, 'audio', expectedFileName, 'audio/mpeg');

  return {
    fileName: expectedFileName,
    outputPath: expectedOutputPath,
    audioUrl,
    durationSeconds,
    fileSizeBytes: stats.size,
    detectedTitle,
  };
}

function fetchUrlTitle(videoUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      resolveYtDlpBinary(),
      [...buildBaseYtDlpArgs(), '--get-title', '--', videoUrl],
      {
        windowsHide: true,
        timeout: 30000,
      }
    );
    let stdout = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      const title = stdout.trim();
      if (code === 0 && title) resolve(title);
      else reject(new Error('Could not fetch title'));
    });
  });
}
