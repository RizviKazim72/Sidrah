import { FeedbackButton } from './FeedbackButton';
import { LinearGradient } from 'expo-linear-gradient';
import { Disc3, Pause, Play, RotateCw, X } from 'lucide-react-native';
import React from 'react';
import { Alert, Image, Text, View } from 'react-native';
import { useCategories } from '../context/CategoryContext';
import { Holdable } from '../context/DeleteInteractionContext';
import { usePlayer } from '../context/PlayerContext';
import { resolveMediaUrl, sidraApi } from '../services/api';

export function MiniPlayer() {
  const { currentTrack, isPlaying, playbackError, playTrack, positionMs, durationMs, skipSeconds, togglePlayPause,
    skipForward, setFullPlayerOpen, dismissPlayer } = usePlayer();
  const { refresh } = useCategories();
  if (!currentTrack) return null;
  const progress = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;
  const cover = resolveMediaUrl(currentTrack.coverImageUrl);
  const trash = () => Alert.alert('Move to Trash?', currentTrack.title, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Move to Trash', onPress: async () => {
      try {
        await sidraApi.deleteTrack(currentTrack._id);
        await dismissPlayer();
        void refresh();
      } catch (err) { Alert.alert('Error', err instanceof Error ? err.message : 'Could not move audio.'); }
    } },
  ]);
  return (
    <Holdable itemName={currentTrack.title} onDelete={trash} onPress={() => setFullPlayerOpen(true)}
      className="mx-3 mb-2 overflow-hidden rounded-2xl border border-white/20 shadow-2xl">
      <LinearGradient colors={['#303254', '#243748']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
        <View className="flex-row items-center px-3 py-2.5">
          {cover ? <Image source={{ uri: cover }} className="h-11 w-11 rounded-xl bg-card" /> : (
            <View className="h-11 w-11 items-center justify-center rounded-xl border border-crimson/40 bg-crimson/20">
              <Disc3 size={22} color="#C2B5FF" />
            </View>
          )}
          <View className="ml-3 flex-1">
            <Text numberOfLines={1} className="font-sans-bold text-sm text-ivory">{currentTrack.title}</Text>
            <Text numberOfLines={1} className="font-sans text-xs text-mist">{currentTrack.category}</Text>
          </View>
          <FeedbackButton onPress={(e) => { e.stopPropagation(); void skipForward(); }}
            className="mr-2 flex-row items-center rounded-full border border-white/10 bg-card px-2 py-1.5">
            <RotateCw size={13} color="#F4F1FF" />
            <Text className="ml-1 font-sans-semibold text-[11px] text-ivory">{skipSeconds}s</Text>
          </FeedbackButton>
          <FeedbackButton onPress={(e) => { e.stopPropagation(); void togglePlayPause(); }}
            className="h-10 w-10 items-center justify-center rounded-full bg-crimson">
            {isPlaying ? <Pause size={18} color="#FFFFFF" fill="#FFFFFF" /> : <Play size={18} color="#FFFFFF" fill="#FFFFFF" />}
          </FeedbackButton>
          <FeedbackButton accessibilityLabel="Dismiss player" onPress={(e) => { e.stopPropagation(); void dismissPlayer(); }} className="ml-1 p-1.5">
            <X size={15} color="#A9B3CA" />
          </FeedbackButton>
        </View>
      </LinearGradient>
      {playbackError ? (
        <View className="flex-row items-center justify-between bg-rose-950 px-3 py-2">
          <Text className="flex-1 font-sans text-xs text-rose-200">Audio could not be played.</Text>
          <FeedbackButton onPress={(event) => { event.stopPropagation(); void playTrack(currentTrack); }}>
            <Text className="font-sans-semibold text-xs text-white">Retry</Text>
          </FeedbackButton>
        </View>
      ) : null}
      <View className="h-[2.5px] w-full bg-white/10">
        <View className="h-full bg-crimson-bright" style={{ width: `${progress}%` }} />
      </View>
    </Holdable>
  );
}
