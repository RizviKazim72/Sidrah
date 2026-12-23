import { FeedbackButton } from './FeedbackButton';
/**
 * @file TrackActionModal.tsx
 * @description Modal for managing a track: rename file/title, update reciter,
 * change Shia audio category, upload a custom cover image, or delete the track.
 */

import * as ImagePicker from 'expo-image-picker';
import { Download, ImagePlus, X } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { sidraApi } from '../services/api';
import { saveTrackToPhone } from '../services/downloadHelper';
import { SidraCategory, Track } from '../types/sidra';
import { useCategories } from '../context/CategoryContext';

interface Props {
  track: Track | null;
  onClose: () => void;
  onUpdated: (track: Track) => void;
}

export function TrackActionModal({ track, onClose, onUpdated }: Props) {
  const { categories } = useCategories();
  const [title, setTitle] = useState('');
  const [reciter, setReciter] = useState('');
  const [category, setCategory] = useState<SidraCategory>('Dua');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (track) {
      setTitle(track.title);
      setReciter(track.reciter);
      setCategory(track.category);
    }
  }, [track]);

  if (!track) return null;

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert('Validation', 'Track name cannot be empty.');
      return;
    }
    try {
      setSaving(true);
      const res = await sidraApi.updateTrack(track._id, {
        title: title.trim(),
        reciter: reciter.trim(),
        category,
      });
      onUpdated(res.track);
      onClose();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handlePickCover = async () => {
    try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
      setSaving(true);
      const res = await sidraApi.uploadTrackCover(track._id, {
        uri: asset.uri,
        name: asset.fileName || `cover_${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
      });
      onUpdated(res.track);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Cover upload failed');
    } finally {
      setSaving(false);
    }
  };


  return (
    <Modal visible={Boolean(track)} transparent animationType="fade" onRequestClose={() => { if (!saving) onClose(); }}>
      <View className="flex-1 justify-end bg-black/80">
        <View className="rounded-t-3xl border-t border-crimson/40 bg-void px-5 pb-8 pt-5">
          <View className="mb-4 flex-row items-center justify-between">
            <Text className="font-sans-bold text-lg text-ivory">Edit Track</Text>
            <FeedbackButton onPress={onClose} disabled={saving} accessibilityLabel="Close track editor" className="rounded-full bg-card p-2">
              <X size={18} color="#A9B3CA" />
            </FeedbackButton>
          </View>

          <Text className="mb-1.5 font-sans-semibold text-xs text-mist">Rename File / Title</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Track title"
            placeholderTextColor="#69748D"
            className="mb-3 rounded-xl border border-white/15 bg-card px-3.5 py-3 font-sans text-sm text-ivory"
          />

          <Text className="mb-1.5 font-sans-semibold text-xs text-mist">Reciter / Qari / Zakir</Text>
          <TextInput
            value={reciter}
            onChangeText={setReciter}
            placeholder="Reciter name"
            placeholderTextColor="#69748D"
            className="mb-4 rounded-xl border border-white/15 bg-card px-3.5 py-3 font-sans text-sm text-ivory"
          />

          <Text className="mb-2 font-sans-semibold text-xs text-mist">Category</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-5">
            <View className="flex-row gap-2">
              {[...new Set([...categories.map((item) => item.name), ...(track.category === 'Uncategorized' ? ['Uncategorized'] : [])])].map((cat) => (
                <FeedbackButton
                  key={cat}
                  onPress={() => setCategory(cat)}
                  className={`rounded-full px-3.5 py-1.5 border ${
                    category === cat
                      ? 'bg-crimson border-crimson-bright'
                      : 'bg-card border-white/10'
                  }`}
                >
                  <Text className="font-sans-semibold text-xs text-ivory">{cat}</Text>
                </FeedbackButton>
              ))}
            </View>
          </ScrollView>

          <View className="flex-row gap-3">
            <FeedbackButton
              onPress={handlePickCover}
              disabled={saving}
              className="flex-1 flex-row items-center justify-center rounded-xl border border-white/15 bg-card py-3"
            >
              <ImagePlus size={16} color="#C2B5FF" />
              <Text className="ml-2 font-sans-semibold text-xs text-ivory">Cover Art</Text>
            </FeedbackButton>

            <FeedbackButton
              onPress={async () => {
                try {
                  setSaving(true);
                  await saveTrackToPhone(track);
                } catch (err) {
                  Alert.alert('Download Error', err instanceof Error ? err.message : 'Failed');
                } finally {
                  setSaving(false);
                }
              }}
              disabled={saving}
              className="flex-1 flex-row items-center justify-center rounded-xl border border-white/15 bg-card py-3"
            >
              <Download size={16} color="#C2B5FF" />
              <Text className="ml-2 font-sans-semibold text-xs text-ivory">Save MP3</Text>
            </FeedbackButton>

          </View>

          <FeedbackButton
            onPress={handleSave}
            disabled={saving}
            className="mt-4 items-center rounded-xl bg-crimson py-3.5"
          >
            {saving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text className="font-sans-bold text-sm text-white">Save Changes</Text>
            )}
          </FeedbackButton>
        </View>
      </View>
    </Modal>
  );
}
