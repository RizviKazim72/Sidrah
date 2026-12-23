import { FeedbackButton } from '../components/FeedbackButton';
import { ArrowLeft, RotateCcw, Trash2 } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, View } from 'react-native';
import { Holdable, useDeleteInteractions } from '../context/DeleteInteractionContext';
import { useCategories } from '../context/CategoryContext';
import { sidraApi } from '../services/api';
import { ArchivedItem, Track } from '../types/sidra';

export function TrashScreen({ onBack }: { onBack: () => void }) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [items, setItems] = useState<ArchivedItem[]>([]);
  const { confirmTyped, armedName } = useDeleteInteractions();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { refresh } = useCategories();
  const load = useCallback(async () => {
    try {
      const [audio, archive] = await Promise.all([sidraApi.getTrash(), sidraApi.getArchivedItems()]);
      setTracks(audio.tracks); setItems(archive.items); setError('');
    }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load Trash.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void Promise.resolve().then(load); }, [load]);
  const restore = async (track: Track) => {
    try {
      await sidraApi.restoreTrack(track._id);
      setTracks((prev) => prev.filter((t) => t._id !== track._id));
      void refresh();
    } catch (err) { Alert.alert('Restore failed', err instanceof Error ? err.message : 'Please try again.'); }
  };
  const remove = (track: Track) => Alert.alert('Delete permanently?',
    `“${track.title}” will be permanently deleted.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete permanently', style: 'destructive', onPress: async () => {
        try {
          await sidraApi.permanentlyDeleteTrack(track._id);
          setTracks((prev) => prev.filter((t) => t._id !== track._id));
        } catch (err) { Alert.alert('Delete failed', err instanceof Error ? err.message : 'Please try again.'); }
      } },
    ]);
  const restoreItem = async (item: ArchivedItem) => {
    try {
      await sidraApi.restoreArchivedItem(item._id);
      setItems((prev) => prev.filter((i) => i._id !== item._id));
      void refresh();
    } catch (err) { Alert.alert('Restore failed', err instanceof Error ? err.message : 'Please try again.'); }
  };
  const removeItem = (item: ArchivedItem) => confirmTyped({
    kind: item.kind, name: item.name, permanent: true, action: async () => {
      await sidraApi.deleteArchivedItem(item._id);
      setItems((prev) => prev.filter((i) => i._id !== item._id));
    },
  });
  return (
    <ScrollView scrollEnabled={!armedName} className="flex-1 bg-obsidian px-5 pt-4" contentContainerStyle={{ paddingBottom: 150 }}>
      <FeedbackButton onPress={onBack} className="mb-4 flex-row items-center self-start">
        <ArrowLeft size={18} color="#C2B5FF" />
        <Text className="ml-2 font-sans-semibold text-sm text-crimson-bright">Profile</Text>
      </FeedbackButton>
      <Text className="font-sans-bold text-3xl text-ivory">Trash bin</Text>
      <Text className="mb-5 mt-1 font-sans text-sm text-mist">Restore deleted items or hold and drag them to delete permanently.</Text>
      {loading ? <ActivityIndicator color="#C2B5FF" /> : null}
      {error ? <FeedbackButton onPress={() => void load()}><Text className="text-rose-300">{error} Tap to retry.</Text></FeedbackButton> : null}
      {!loading && !error && !tracks.length && !items.length ? (
        <View className="items-center rounded-3xl border border-white/10 bg-card p-8">
          <Trash2 size={28} color="#C2B5FF" />
          <Text className="mt-3 font-sans-bold text-base text-ivory">Trash is empty</Text>
        </View>
      ) : null}
      {items.map((item) => (
        <Holdable key={item._id} itemName={item.name} onDelete={() => removeItem(item)}
          className="mb-2 flex-row items-center rounded-2xl border border-white/10 bg-card p-3">
          <View className="flex-1">
            <Text numberOfLines={1} className="font-sans-bold text-sm text-ivory">{item.name}</Text>
            <Text className="font-sans text-xs capitalize text-mist">{item.kind}</Text>
          </View>
          <FeedbackButton onPress={() => void restoreItem(item)} className="flex-row items-center rounded-full bg-crimson/20 px-3 py-2">
            <RotateCcw size={15} color="#C2B5FF" />
            <Text className="ml-1.5 font-sans-semibold text-xs text-ivory">Restore</Text>
          </FeedbackButton>
        </Holdable>
      ))}
      {tracks.map((track) => (
        <Holdable key={track._id} itemName={track.title} onDelete={() => remove(track)}
          className="mb-2 flex-row items-center rounded-2xl border border-white/10 bg-card p-3">
          <View className="flex-1">
            <Text numberOfLines={1} className="font-sans-bold text-sm text-ivory">{track.title}</Text>
            <Text className="font-sans text-xs text-mist">{track.category}</Text>
          </View>
          <FeedbackButton onPress={() => void restore(track)} className="flex-row items-center rounded-full bg-crimson/20 px-3 py-2">
            <RotateCcw size={15} color="#C2B5FF" />
            <Text className="ml-1.5 font-sans-semibold text-xs text-ivory">Restore</Text>
          </FeedbackButton>
        </Holdable>
      ))}
    </ScrollView>
  );
}
