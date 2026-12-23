/**
 * @file PlayerContext.tsx
 * @description Global audio playback engine for SIDRA using `expo-audio` (SDK 58 / Expo Go compatible).
 * Features:
 * - Play / Pause / Seek
 * - Queue management (Next / Previous track)
 * - Loop modes: 'off' | 'one' (single track repeat) | 'all' (queue repeat)
 * - Configurable 5s / 10s / 15s forward & backward skip
 * - Background audio mode enabled
 */

import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { resolveMediaUrl } from '../services/api';
import { LoopMode, SkipInterval, Track } from '../types/sidra';
import { useAuth } from './AuthContext';

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  isPlaying: boolean;
  isBuffering: boolean;
  playbackError: string | null;
  positionMs: number;
  durationMs: number;
  loopMode: LoopMode;
  skipSeconds: SkipInterval;
  isFullPlayerOpen: boolean;
  setFullPlayerOpen: (open: boolean) => void;
  setSkipSeconds: (sec: SkipInterval) => void;
  cycleLoopMode: () => void;
  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>;
  togglePlayPause: () => Promise<void>;
  seekTo: (ms: number) => Promise<void>;
  skipForward: (customSeconds?: SkipInterval) => Promise<void>;
  skipBackward: (customSeconds?: SkipInterval) => Promise<void>;
  playNext: () => Promise<void>;
  playPrevious: () => Promise<void>;
  dismissPlayer: () => Promise<void>;
  syncUpdatedTrack: (updated: Track) => void;
}

const PlayerContext = createContext<PlayerContextValue | undefined>(undefined);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const ownerRef = useRef(user?._id);
  const player = useAudioPlayer(null, { updateInterval: 400 });
  const status = useAudioPlayerStatus(player);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [loopMode, setLoopMode] = useState<LoopMode>('off');
  const [skipSeconds, setSkipSeconds] = useState<SkipInterval>(10);
  const [isFullPlayerOpen, setFullPlayerOpen] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);

  const loopModeRef = useRef<LoopMode>(loopMode);
  loopModeRef.current = loopMode;

  const queueRef = useRef<Track[]>(queue);
  queueRef.current = queue;

  const currentTrackRef = useRef<Track | null>(currentTrack);
  currentTrackRef.current = currentTrack;

  useEffect(() => {
    const nextOwner = user?._id;
    if (ownerRef.current && ownerRef.current !== nextOwner) {
      player.pause();
      setCurrentTrack(null);
      setQueue([]);
      setFullPlayerOpen(false);
      setPlaybackError(null);
    }
    ownerRef.current = nextOwner;
  }, [user?._id, player]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'duckOthers',
    }).catch(() => {});
  }, []);

  const playTrack = useCallback(
    async (track: Track, newQueue?: Track[]) => {
      try {
        setPlaybackError(null);
        if (newQueue) {
          setQueue(newQueue);
        } else if (!queueRef.current.some((item) => item._id === track._id)) {
          setQueue([track]);
        }

        setCurrentTrack(track);
        const uri = resolveMediaUrl(track.audioUrl);
        player.replace({ uri });
        player.loop = loopModeRef.current === 'one';
        player.play();
      } catch (error) {
        setPlaybackError(error instanceof Error ? error.message : 'Could not play this audio.');
      }
    },
    [player]
  );

  const playNext = useCallback(async () => {
    const list = queueRef.current;
    const active = currentTrackRef.current;
    if (!active || list.length === 0) return;

    const idx = list.findIndex((t) => t._id === active._id);
    if (idx === -1) return;

    const nextIdx = idx + 1;
    if (nextIdx < list.length) {
      await playTrack(list[nextIdx]);
    } else if (loopModeRef.current === 'all') {
      await playTrack(list[0]);
    }
  }, [playTrack]);

  const playPrevious = useCallback(async () => {
    const list = queueRef.current;
    const active = currentTrackRef.current;
    if (!active || list.length === 0) return;

    if ((status.currentTime || 0) > 3) {
      await player.seekTo(0);
      return;
    }

    const idx = list.findIndex((t) => t._id === active._id);
    if (idx <= 0 && loopModeRef.current !== 'all') {
      await player.seekTo(0);
      return;
    }
    const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
    await playTrack(list[prevIdx]);
  }, [playTrack, player, status.currentTime]);

  // Auto-advance when track finishes
  useEffect(() => {
    if (status.didJustFinish && loopModeRef.current !== 'one') {
      playNext().catch(() => {});
    }
  }, [status.didJustFinish, playNext]);

  const togglePlayPause = async () => {
    if (!currentTrack) return;
    try {
      if (status.playing) {
        player.pause();
      } else {
        if (status.didJustFinish) await player.seekTo(0);
        player.play();
      }
    } catch {
      setPlaybackError('Could not change playback. Please retry.');
    }
  };

  const positionMs = Math.round((status.currentTime || 0) * 1000);
  const durationMs = Math.round(
    ((status.duration || currentTrack?.durationSeconds || 0) as number) * 1000
  );

  const seekTo = async (ms: number) => {
    const clampedSec = Math.max(0, Math.min(ms, durationMs || ms)) / 1000;
    try { await player.seekTo(clampedSec); }
    catch { setPlaybackError('Could not seek in this audio. Please retry.'); }
  };

  const skipForward = async (customSeconds?: SkipInterval) => {
    const sec = customSeconds ?? skipSeconds;
    await seekTo(positionMs + sec * 1000);
  };

  const skipBackward = async (customSeconds?: SkipInterval) => {
    const sec = customSeconds ?? skipSeconds;
    await seekTo(Math.max(0, positionMs - sec * 1000));
  };

  const cycleLoopMode = () => {
    const next: LoopMode = loopMode === 'off' ? 'one' : loopMode === 'one' ? 'all' : 'off';
    setLoopMode(next);
    player.loop = next === 'one';
  };

  const syncUpdatedTrack = (updated: Track) => {
    if (currentTrack?._id === updated._id) {
      setCurrentTrack(updated);
    }
    setQueue((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
  };

  const dismissPlayer = async () => {
    try {
      player.pause();
      await player.seekTo(0);
    } catch {
      // Ignore if player has no loaded source
    }
    setCurrentTrack(null);
    setPlaybackError(null);
    setFullPlayerOpen(false);
  };

  return (
    <PlayerContext.Provider
      value={{
        currentTrack,
        queue,
        isPlaying: Boolean(status.playing),
        isBuffering: Boolean(status.isBuffering),
        playbackError: playbackError || (currentTrack ? status.error : null),
        positionMs,
        durationMs,
        loopMode,
        skipSeconds,
        isFullPlayerOpen,
        setFullPlayerOpen,
        setSkipSeconds,
        cycleLoopMode,
        playTrack,
        togglePlayPause,
        seekTo,
        skipForward,
        skipBackward,
        playNext,
        playPrevious,
        dismissPlayer,
        syncUpdatedTrack,
      }}
    >
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used within PlayerProvider');
  return ctx;
}
