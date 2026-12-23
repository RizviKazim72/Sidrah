import { FeedbackButton } from '../components/FeedbackButton';
/**
 * @file ConverterScreen.tsx
 * @description 1-Click MP4-to-MP3 Converter Studio for SIDRA.
 * Supports:
 * 1. Pasting any social video URL (YouTube, Instagram, X, Facebook) -> instant MP3 extraction.
 * 2. Picking a local MP4/video file from the phone or computer -> instant MP3 conversion.
 */

import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Film, Link2, Sparkles } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, Text, TextInput, View } from 'react-native';
import { usePlayer } from '../context/PlayerContext';
import { useCategories } from '../context/CategoryContext';
import { StudioArtwork } from '../components/PrismArtwork';
import { sidraApi } from '../services/api';
import { saveTrackToPhone } from '../services/downloadHelper';
import { PickedFile, SidraCategory } from '../types/sidra';

export function ConverterScreen() {
  const { playTrack } = usePlayer();
  const { categories, refresh } = useCategories();

  const [mode, setMode] = useState<'url' | 'file'>('url');
  const [url, setUrl] = useState('');
  const [selectedVideo, setSelectedVideo] = useState<PickedFile | null>(null);
  const [title, setTitle] = useState('');
  const [reciter, setReciter] = useState('');
  const [selectedCategory, setCategory] = useState<SidraCategory>('');
  const categoryOptions = categories.length ? categories.map((item) => item.name) : ['Uncategorized'];
  const category = categoryOptions.includes(selectedCategory) ? selectedCategory : categoryOptions[0];
  const [converting, setConverting] = useState(false);

  const handlePickMp4 = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['video/mp4', 'video/*'],
      copyToCacheDirectory: true,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    setSelectedVideo({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType || 'video/mp4',
    });
  };

  const handleConvert = async () => {
    try {
      setConverting(true);
      let track;

      if (mode === 'url') {
        let validUrl = false;
        try { validUrl = new URL(url.trim()).protocol === 'https:'; } catch { /* Invalid URL */ }
        if (!validUrl) {
          Alert.alert('Invalid URL', 'Paste an HTTPS link from YouTube, Instagram, X or Facebook.');
          return;
        }
        const res = await sidraApi.convertSocialUrl({
          url: url.trim(),
          title: title.trim() || undefined,
          reciter: reciter.trim() || undefined,
          category,
        });
        track = res.track;
        setUrl('');
      } else {
        if (!selectedVideo) {
          Alert.alert('No Video', 'Please pick an MP4 video file first.');
          return;
        }
        const res = await sidraApi.convertLocalMp4({
          video: selectedVideo,
          title: title.trim() || undefined,
          reciter: reciter.trim() || undefined,
          category,
        });
        track = res.track;
        setSelectedVideo(null);
      }

      setTitle('');
      setReciter('');
      void refresh();

      Alert.alert('Converted to MP3', `"${track.title}" is saved in SIDRA!`, [
        {
          text: 'Save to Phone',
          onPress: () => saveTrackToPhone(track).catch(() => {}),
        },
        { text: 'Play Now', onPress: () => playTrack(track) },
        { text: 'Done' },
      ]);
    } catch (err) {
      Alert.alert('Conversion Error', err instanceof Error ? err.message : 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-obsidian px-5 pt-4"
      contentContainerStyle={{ paddingBottom: 150 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={{ borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(203,190,255,0.24)' }}>
        <LinearGradient colors={['#34305A', '#244448', '#172838']}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 174 }}>
          <View pointerEvents="none" style={{ position: 'absolute', right: -10, top: 0, bottom: 0, width: '48%' }}>
            <StudioArtwork />
          </View>
          <LinearGradient pointerEvents="none" colors={['rgba(52,48,90,0.9)', 'rgba(52,48,90,0)']}
            start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
            style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '58%' }} />
          <View className="items-start justify-center px-5 py-5">
            <View className="mb-2 rounded-full border border-white/20 bg-white/10 px-3 py-1">
              <Text className="font-sans-semibold text-[10px] tracking-[1.5px] text-crimson-bright">SIDRA STUDIO</Text>
            </View>
            <Text className="font-sans-bold text-2xl text-ivory">Convert audio</Text>
            <Text className="mt-1 font-sans text-xs text-mist">Video to MP3 studio</Text>
          </View>
        </LinearGradient>
      </View>

      <View className="mb-3 mt-7">
        <Text className="font-sans-bold text-xl text-ivory">Choose a source</Text>
        <Text className="mt-1 font-sans text-xs text-mist">Add a video link or select a file.</Text>
      </View>
      <View className="mb-4 flex-row rounded-2xl border border-white/10 bg-card p-1">
        {(['url', 'file'] as const).map((item) => {
          const Icon = item === 'url' ? Link2 : Film;
          const selected = mode === item;
          return (
            <FeedbackButton key={item} onPress={() => setMode(item)}
              accessibilityRole="button" accessibilityState={{ selected }}
              className={'flex-1 flex-row items-center justify-center rounded-xl border py-3 ' +
                (selected ? 'border-crimson/50 bg-crimson/25' : 'border-transparent')}>
              <Icon size={17} color={selected ? '#C2B5FF' : '#A9B3CA'} />
              <Text className={'ml-2 font-sans-semibold text-sm ' + (selected ? 'text-ivory' : 'text-mist')}>
                {item === 'url' ? 'Video link' : 'Local file'}
              </Text>
            </FeedbackButton>
          );
        })}
      </View>
      {mode === 'url' ? (
        <View className="mb-5 rounded-2xl border border-white/10 bg-card p-4">
          <View className="mb-2 flex-row items-center">
            <Link2 size={16} color="#C2B5FF" />
            <Text className="ml-2 font-sans-semibold text-sm text-ivory">Video URL</Text>
          </View>
          <TextInput value={url} onChangeText={setUrl} autoCapitalize="none"
            keyboardType="url" autoCorrect={false} accessibilityLabel="Video URL"
            placeholder="Paste your video link" placeholderTextColor="#8290AA"
            className="rounded-xl border border-white/10 bg-void px-3 py-3 font-sans text-sm text-ivory" />
          <Text className="mt-2 font-sans text-xs text-mist">YouTube, Instagram, X and Facebook</Text>
        </View>
      ) : (
        <FeedbackButton onPress={handlePickMp4}
          className="mb-5 items-center rounded-2xl border border-dashed border-crimson/50 bg-card px-4 py-6">
          <View className="h-12 w-12 items-center justify-center rounded-2xl bg-crimson/20">
            <Film size={24} color="#C2B5FF" />
          </View>
          <Text className="mt-3 font-sans-bold text-sm text-ivory">{selectedVideo ? selectedVideo.name : 'Choose a video file'}</Text>
          <Text className="mt-1 font-sans text-xs text-mist">MP4, MOV, MKV, WEBM</Text>
        </FeedbackButton>
      )}

      <View className="mb-4 rounded-3xl border border-white/10 bg-card p-4">
        <Text className="font-sans-bold text-lg text-ivory">Track details</Text>
        <Text className="mb-4 mt-1 font-sans text-xs text-mist">Personalize the saved audio.</Text>
        <Text className="mb-2 font-sans-semibold text-xs text-mist">Track name · Optional</Text>
        <TextInput value={title} onChangeText={setTitle} placeholder="Auto-detect title"
          placeholderTextColor="#8290AA"
          className="mb-4 rounded-xl border border-white/10 bg-void px-3 py-3 font-sans text-sm text-ivory" />
        <Text className="mb-2 font-sans-semibold text-xs text-mist">Reciter / Qari / Zakir · Optional</Text>
        <TextInput value={reciter} onChangeText={setReciter} placeholder="Enter a name"
          placeholderTextColor="#8290AA"
          className="mb-4 rounded-xl border border-white/10 bg-void px-3 py-3 font-sans text-sm text-ivory" />
        <Text className="mb-2 font-sans-semibold text-xs text-mist">Category</Text>
        <View className="flex-row flex-wrap gap-2">
          {categoryOptions.map((cat) => (
            <FeedbackButton key={cat} onPress={() => setCategory(cat)}
              accessibilityRole="button" accessibilityState={{ selected: category === cat }}
              className={'rounded-full border px-3 py-2 ' +
                (category === cat ? 'border-crimson-bright bg-crimson/25' : 'border-white/10 bg-void')}>
              <Text className="font-sans-semibold text-xs text-ivory">{cat}</Text>
            </FeedbackButton>
          ))}
        </View>
      </View>
      <FeedbackButton onPress={handleConvert} disabled={converting} accessibilityRole="button"
        style={{ borderRadius: 18, overflow: 'hidden' }}>
        <LinearGradient colors={['#7562C6', '#526FA9']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          className="flex-row items-center justify-center py-4">
          {converting ? <ActivityIndicator color="#FFFFFF" /> : <Sparkles size={18} color="#FFFFFF" />}
          <Text className="ml-2 font-sans-bold text-sm text-white">{converting ? 'Converting to MP3...' : 'Convert to MP3'}</Text>
        </LinearGradient>
      </FeedbackButton>
    </ScrollView>
  );
}
