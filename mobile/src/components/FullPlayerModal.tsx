import { FeedbackButton } from './FeedbackButton';
/**
 * @file FullPlayerModal.tsx
 * @description Immersive full-screen audio player for SIDRA (سِدْرَة).
 * Features:
 * - Deep obsidian-to-crimson gradient aesthetic
 * - Interactive seek bar with elapsed & remaining timestamps
 * - Configurable 5s / 10s / 15s skip backward & forward buttons
 * - Loop mode toggle (Off / Repeat One / Repeat All)
 * - Integrated Lyrics & Text panel (Arabic script, Transliteration, Translation, Plain Text)
 *   with inline editing & MongoDB persistence.
 */

import { LinearGradient } from 'expo-linear-gradient';
import {
  BookOpen,
  ChevronDown,
  Edit3,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Save,
  SkipBack,
  SkipForward,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePlayer } from '../context/PlayerContext';
import { Holdable, ModalDeleteTarget, useDeleteInteractions } from '../context/DeleteInteractionContext';
import { useCategories } from '../context/CategoryContext';
import { ArabicLogo } from './ArabicLogo';
import { HeroArtwork } from './PrismArtwork';
import { LyricsReader } from './LyricsReader';
import { SeekBar } from './SeekBar';
import { resolveMediaUrl, sidraApi } from '../services/api';
import { SkipInterval } from '../types/sidra';

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function FullPlayerModal() {
  const insets = useSafeAreaInsets();
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    playbackError,
    playTrack,
    positionMs,
    durationMs,
    loopMode,
    skipSeconds,
    isFullPlayerOpen,
    setFullPlayerOpen,
    setSkipSeconds,
    cycleLoopMode,
    togglePlayPause,
    seekTo,
    skipForward,
    skipBackward,
    playNext,
    playPrevious,
    syncUpdatedTrack,
    dismissPlayer,
  } = usePlayer();
  const { refresh: refreshCategories } = useCategories();
  const { armedName, clear: clearArmed } = useDeleteInteractions();

  const [showLyrics, setShowLyrics] = useState(false);
  const [editingLyrics, setEditingLyrics] = useState(false);
  const [savingLyrics, setSavingLyrics] = useState(false);
  const [arabic, setArabic] = useState('');
  const [transliteration, setTransliteration] = useState('');
  const [translation, setTranslation] = useState('');
  const [plainText, setPlainText] = useState('');
  const readerLyrics = useMemo(
    () => ({ arabic, transliteration, translation, plainText }),
    [arabic, transliteration, translation, plainText],
  );
  const startEditingLyrics = useCallback(() => setEditingLyrics(true), []);

  useEffect(() => {
    if (currentTrack) {
      setArabic(currentTrack.lyrics?.arabic || '');
      setTransliteration(currentTrack.lyrics?.transliteration || '');
      setTranslation(currentTrack.lyrics?.translation || '');
      setPlainText(currentTrack.lyrics?.plainText || '');
      setEditingLyrics(false);
    }
  }, [currentTrack]);

  if (!currentTrack) return null;

  const coverUri = resolveMediaUrl(currentTrack.coverImageUrl);
  const discardLyrics = () => {
    setArabic(currentTrack.lyrics?.arabic || '');
    setTransliteration(currentTrack.lyrics?.transliteration || '');
    setTranslation(currentTrack.lyrics?.translation || '');
    setPlainText(currentTrack.lyrics?.plainText || '');
    setEditingLyrics(false);
  };
  const leaveEditor = (next: () => void) => {
    if (savingLyrics) return;
    const original = currentTrack.lyrics;
    const changed = editingLyrics && (
      arabic !== (original?.arabic || '') || transliteration !== (original?.transliteration || '') ||
      translation !== (original?.translation || '') || plainText !== (original?.plainText || '')
    );
    if (changed) {
      Alert.alert('Discard changes?', 'Your unsaved lyrics will be lost.', [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: () => { discardLyrics(); next(); } },
      ]);
    } else {
      if (editingLyrics) discardLyrics();
      next();
    }
  };
  const closePlayer = () => {
    if (armedName) { clearArmed(); return; }
    leaveEditor(() => { setShowLyrics(false); setFullPlayerOpen(false); });
  };
  const trashCurrent = () => Alert.alert('Move to Trash?', currentTrack.title, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Move to Trash', onPress: async () => {
      try { await sidraApi.deleteTrack(currentTrack._id); await dismissPlayer(); void refreshCategories(); }
      catch (err) { Alert.alert('Error', err instanceof Error ? err.message : 'Could not move audio.'); }
    } },
  ]);

  const handleSaveLyrics = async () => {
    try {
      setSavingLyrics(true);
      const res = await sidraApi.updateTrackLyrics(currentTrack._id, {
        arabic,
        transliteration,
        translation,
        plainText,
      });
      syncUpdatedTrack(res.track);
      setEditingLyrics(false);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save lyrics');
    } finally {
      setSavingLyrics(false);
    }
  };

  return (
    <Modal visible={isFullPlayerOpen} animationType="slide" statusBarTranslucent onRequestClose={closePlayer}>
      <LinearGradient
        colors={['#34305A', '#151D32', '#0C1020']}
        locations={[0, 0.42, 1]}
        style={{ flex: 1, paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}
      >
        {/* Top Bar */}
        <View className="flex-row items-center justify-between px-5 pb-3">
          <FeedbackButton
            onPress={closePlayer}
            accessibilityLabel="Close full player"
            className="h-10 w-10 items-center justify-center rounded-full bg-white/10"
          >
            <ChevronDown size={22} color="#F4F1FF" />
          </FeedbackButton>

          <View className="items-center">
            <Text className="font-sans-semibold text-[11px] uppercase tracking-[2px] text-crimson-bright">
              {currentTrack.category}
            </Text>
            <ArabicLogo compact />
          </View>

          <FeedbackButton
            onPress={() => leaveEditor(() => setShowLyrics((v) => !v))}
            accessibilityLabel={showLyrics ? 'Show artwork' : 'Show lyrics'}
            accessibilityState={{ selected: showLyrics }}
            className={`h-10 flex-row items-center rounded-full px-3.5 border ${
              showLyrics ? 'bg-crimson border-crimson-bright' : 'bg-white/10 border-white/15'
            }`}
          >
            <BookOpen size={16} color="#F4F1FF" />
            <Text className="ml-1.5 font-sans-semibold text-xs text-ivory">Lyrics</Text>
          </FeedbackButton>
        </View>

        {playbackError ? (
          <View className="mx-5 mb-3 flex-row items-center rounded-2xl border border-rose-400/40 bg-rose-950 px-4 py-3">
            <Text className="flex-1 font-sans text-xs text-rose-200">Audio could not be played. Check your connection.</Text>
            <FeedbackButton onPress={() => void playTrack(currentTrack)} className="ml-2 rounded-full bg-white/10 px-3 py-2">
              <Text className="font-sans-semibold text-xs text-white">Retry</Text>
            </FeedbackButton>
          </View>
        ) : null}
        {showLyrics ? (
          /* Lyrics & Recitation Text View */
          <ScrollView className="flex-1 px-5" showsVerticalScrollIndicator={false}>
            <View className="mb-3 flex-row items-center justify-between">
              <Holdable itemName={currentTrack.title} onDelete={trashCurrent}>
                <Text className="font-sans-bold text-lg text-ivory">{currentTrack.title}</Text>
              </Holdable>
              {!editingLyrics ? (
                <FeedbackButton
                  onPress={() => setEditingLyrics(true)}
                  className="flex-row items-center rounded-full bg-elevated px-3 py-1.5 border border-crimson/40"
                >
                  <Edit3 size={14} color="#C2B5FF" />
                  <Text className="ml-1.5 font-sans-semibold text-xs text-ivory">Edit Lyrics</Text>
                </FeedbackButton>
              ) : (
                <View className="flex-row items-center gap-2">
                <FeedbackButton onPress={() => leaveEditor(() => {})} disabled={savingLyrics}
                  className="rounded-full bg-white/10 px-3 py-2">
                  <Text className="font-sans-semibold text-xs text-mist">Cancel</Text>
                </FeedbackButton>
                <FeedbackButton
                  onPress={handleSaveLyrics}
                  disabled={savingLyrics}
                  className="flex-row items-center rounded-full bg-crimson px-3.5 py-1.5"
                >
                  {savingLyrics ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <>
                      <Save size={14} color="#FFF" />
                      <Text className="ml-1.5 font-sans-bold text-xs text-white">Save</Text>
                    </>
                  )}
                </FeedbackButton>
                </View>
              )}
            </View>

            {editingLyrics ? (
              <View className="gap-4 pb-8">
                <View>
                  <Text className="mb-1.5 font-sans-semibold text-xs text-crimson-bright">
                    Arabic Script (العربية)
                  </Text>
                  <Text className="mb-2 font-sans text-xs text-mist">
                    Put each ayah on a new line, or paste text with verse markers.
                  </Text>
                  <TextInput
                    multiline
                    value={arabic}
                    onChangeText={setArabic}
                    placeholder="Paste Arabic Quran / Dua / Ziyarah text..."
                    placeholderTextColor="#69748D"
                    textAlign="right"
                    className="min-h-[110px] rounded-2xl border border-white/15 bg-card p-3.5 text-lg text-ivory"
                    style={{ fontFamily: 'AlQalam', writingDirection: 'rtl', fontSize: 24, lineHeight: 42 }}
                  />
                </View>

                <View>
                  <Text className="mb-1.5 font-sans-semibold text-xs text-mist">
                    Transliteration / Roman Urdu
                  </Text>
                  <TextInput
                    multiline
                    value={transliteration}
                    onChangeText={setTransliteration}
                    placeholder="Paste transliteration or Nauha/Manqabat lines..."
                    placeholderTextColor="#69748D"
                    className="min-h-[100px] rounded-2xl border border-white/15 bg-card p-3.5 font-sans text-sm text-ivory"
                  />
                </View>

                <View>
                  <Text className="mb-1.5 font-sans-semibold text-xs text-mist">
                    Translation (English / Urdu)
                  </Text>
                  <TextInput
                    multiline
                    value={translation}
                    onChangeText={setTranslation}
                    placeholder="Paste meaning / translation..."
                    placeholderTextColor="#69748D"
                    className="min-h-[100px] rounded-2xl border border-white/15 bg-card p-3.5 font-sans text-sm text-ivory"
                  />
                </View>

                <View>
                  <Text className="mb-1.5 font-sans-semibold text-xs text-mist">
                    General Notes / Full Lyrics
                  </Text>
                  <TextInput
                    multiline
                    value={plainText}
                    onChangeText={setPlainText}
                    placeholder="Additional notes or verses..."
                    placeholderTextColor="#69748D"
                    className="min-h-[90px] rounded-2xl border border-white/15 bg-card p-3.5 font-sans text-sm text-ivory"
                  />
                </View>
              </View>
            ) : (
              <LyricsReader
                key={currentTrack._id}
                lyrics={readerLyrics}
                category={currentTrack.category}
                onEdit={startEditingLyrics}
              />
            )}
          </ScrollView>
        ) : (
          /* Cover Artwork View */
          <View className="flex-1 items-center justify-center px-7">
            <View className="h-72 w-72 overflow-hidden rounded-3xl border border-crimson/40 bg-card shadow-2xl">
              {coverUri ? (
                <Image source={{ uri: coverUri }} className="h-full w-full" resizeMode="cover" />
              ) : (
                <LinearGradient
                  colors={['#34305A', '#192D39', '#0C1020']}
                  className="h-full w-full items-center justify-center"
                >
                  <HeroArtwork />
                </LinearGradient>
              )}
            </View>

            <View className="mt-7 w-full items-center">
              <Holdable itemName={currentTrack.title} onDelete={trashCurrent}>
                <Text numberOfLines={2} className="text-center font-sans-bold text-2xl text-ivory">
                  {currentTrack.title}
                </Text>
              </Holdable>
              {currentTrack.reciter && currentTrack.reciter !== 'Unknown Reciter' ? (
                <Text numberOfLines={1} className="mt-1 font-sans-medium text-sm text-mist">
                  {currentTrack.reciter}
                </Text>
              ) : null}
            </View>
          </View>
        )}

        {/* Controls Dock */}
        <View className="px-6 pt-3">
          {/* Interactive Progress Bar */}
          <SeekBar position={positionMs} duration={durationMs} onSeek={seekTo} />

          <View className="flex-row justify-between">
            <Text className="font-sans text-xs text-mist">{formatTime(positionMs)}</Text>
            <Text className="font-sans text-xs text-mist">{formatTime(durationMs)}</Text>
          </View>

          {/* Skip Interval Selector (5s / 10s / 15s) */}
          <View className="mt-3 flex-row items-center justify-center gap-2">
            <Text className="mr-1 font-sans text-xs text-ash">Skip:</Text>
            {([5, 10, 15] as SkipInterval[]).map((sec) => (
              <FeedbackButton
                key={sec}
                onPress={() => setSkipSeconds(sec)}
                accessibilityLabel={`Skip ${sec} seconds`}
                accessibilityState={{ selected: skipSeconds === sec }}
                className={`rounded-full px-3 py-1 border ${
                  skipSeconds === sec
                    ? 'bg-crimson/25 border-crimson-bright'
                    : 'bg-card border-white/10'
                }`}
              >
                <Text
                  className={`font-sans-semibold text-xs ${
                    skipSeconds === sec ? 'text-crimson-bright' : 'text-mist'
                  }`}
                >
                  {sec}s
                </Text>
              </FeedbackButton>
            ))}
          </View>

          {/* Main Transport Controls */}
          <View className="mt-4 flex-row items-center justify-between">
            {/* Loop Mode */}
            <FeedbackButton onPress={cycleLoopMode} accessibilityLabel={`Repeat mode: ${loopMode}`} className="items-center p-2">
              {loopMode === 'one' ? (
                <Repeat1 size={22} color="#C2B5FF" />
              ) : (
                <Repeat size={22} color={loopMode === 'all' ? '#C2B5FF' : '#A9B3CA'} />
              )}
              <Text className="mt-0.5 font-sans text-[10px] uppercase text-mist">{loopMode}</Text>
            </FeedbackButton>

            {/* Previous Track */}
            <FeedbackButton onPress={playPrevious} accessibilityLabel="Previous track" className="p-2">
              <SkipBack size={26} color="#F4F1FF" fill="#F4F1FF" />
            </FeedbackButton>

            {/* Backward 5/10/15s */}
            <FeedbackButton onPress={() => skipBackward()} accessibilityLabel={`Skip back ${skipSeconds} seconds`} className="items-center p-2">
              <RotateCcw size={24} color="#F4F1FF" />
              <Text className="font-sans-bold text-[10px] text-mist">-{skipSeconds}s</Text>
            </FeedbackButton>

            {/* Play / Pause */}
            <FeedbackButton
              onPress={togglePlayPause}
              accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
              className="h-16 w-16 items-center justify-center rounded-full bg-crimson shadow-lg"
            >
              {isBuffering ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : isPlaying ? (
                <Pause size={28} color="#FFFFFF" fill="#FFFFFF" />
              ) : (
                <Play size={28} color="#FFFFFF" fill="#FFFFFF" />
              )}
            </FeedbackButton>

            {/* Forward 5/10/15s */}
            <FeedbackButton onPress={() => skipForward()} accessibilityLabel={`Skip forward ${skipSeconds} seconds`} className="items-center p-2">
              <RotateCw size={24} color="#F4F1FF" />
              <Text className="font-sans-bold text-[10px] text-mist">+{skipSeconds}s</Text>
            </FeedbackButton>

            {/* Next Track */}
            <FeedbackButton onPress={playNext} accessibilityLabel="Next track" className="p-2">
              <SkipForward size={26} color="#F4F1FF" fill="#F4F1FF" />
            </FeedbackButton>

            {/* Placeholder spacer for symmetry */}
            <View className="w-8" />
          </View>
        </View>
        <ModalDeleteTarget />
      </LinearGradient>
    </Modal>
  );
}
