import { FeedbackButton } from '../components/FeedbackButton';
/**
 * @file HomeScreen.tsx
 * @description Main SIDRA audio sanctuary screen.
 * Layout:
 * 1. Minimal top navbar (Circular favicon logo + SIDRA + Add MP3)
 * 2. Prominent Search bar right below navbar
 * 3. Editorial greeting ("Assalamu Alaikum, <Name>")
 * 4. 2-column "Browse by Category" grid (Title on left, stylized angled emblem on right)
 * 5. Tapping any Category card opens a dedicated Category Page showing clickable Playlists,
 *    Folders, and Audio Tracks. Empty sections remain hidden until content is added.
 */

import * as DocumentPicker from 'expo-document-picker';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  BookOpen,
  Disc3,
  Folder as FolderIcon,
  ListMusic,
  LayoutGrid,
  Headphones,
  Upload,
  Menu,
  MoreVertical,
  Plus,
  Play,
  ChevronRight,
  Search,
  Trash2,
  User,
  Wand2,
  X,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Modal, RefreshControl, ScrollView, Text, TextInput, View } from 'react-native';
import { CardArtwork, HeroArtwork } from '../components/PrismArtwork';
import { ArabicLogo } from '../components/ArabicLogo';
import { CategoryGlyph, categoryColors, gradients } from '../components/CategoryVisuals';
import { TrackActionModal } from '../components/TrackActionModal';
import { useAuth } from '../context/AuthContext';
import { useCategories } from '../context/CategoryContext';
import { Holdable, useDeleteInteractions } from '../context/DeleteInteractionContext';
import { usePlayer } from '../context/PlayerContext';
import { resolveMediaUrl, sidraApi } from '../services/api';
import { Folder, Playlist, SidraCategory, Track } from '../types/sidra';


interface HomeScreenProps {
  initialCategory?: string | null;
  onNavigateTab?: (tab: 'home' | 'library' | 'converter' | 'profile' | 'trash') => void;
}

function CollectionActions({ onPlaylist, onFolder, onAudio }: {
  onPlaylist?: () => void; onFolder?: () => void; onAudio: () => void;
}) {
  return (
    <View className="mb-5 mt-4 flex-row flex-wrap gap-2">
      {[
        ...(onPlaylist ? [{ label: 'Playlist', icon: ListMusic, action: onPlaylist }] : []),
        ...(onFolder ? [{ label: 'Folder', icon: FolderIcon, action: onFolder }] : []),
        { label: 'Audio', icon: Upload, action: onAudio },
      ].map(({ label, icon: Icon, action }) => (
        <FeedbackButton key={label} onPress={action} accessibilityRole="button"
          className="flex-row items-center rounded-full border border-crimson/35 bg-crimson/15 px-3.5 py-2.5">
          <Icon size={15} color="#C2B5FF" />
          <Text className="ml-1.5 font-sans-semibold text-xs text-ivory">{label}</Text>
        </FeedbackButton>
      ))}
    </View>
  );
}

export function HomeScreen({ onNavigateTab, initialCategory }: HomeScreenProps) {
  const { user } = useAuth();
  const { categories, refresh: refreshCategories } = useCategories();
  const { confirmTyped, armedName, clear: clearArmed } = useDeleteInteractions();
  const { currentTrack, playTrack, syncUpdatedTrack, dismissPlayer } = usePlayer();

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [categoryFolders, setCategoryFolders] = useState<Folder[]>([]);
  const [rootFolders, setRootFolders] = useState<Folder[]>([]);
  const [rootFolder, setRootFolder] = useState<Folder | null>(null);
  const [activeCategory, setActiveCategory] = useState<SidraCategory | null>(initialCategory ?? null);

  // Drill-down inside a Playlist clicked from Category page
  const [openedPlaylist, setOpenedPlaylist] = useState<Playlist | null>(null);
  const [playlistFolders, setPlaylistFolders] = useState<Folder[]>([]);
  const [openedFolder, setOpenedFolder] = useState<Folder | null>(null);
  const [playlistTracks, setPlaylistTracks] = useState<Track[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const loadRequest = useRef(0);
  const [uploading, setUploading] = useState(false);
  const [importPickerOpen, setImportPickerOpen] = useState(false);
  const [createKind, setCreateKind] = useState<'playlist' | 'folder' | null>(null);
  const [createName, setCreateName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingTrack, setEditingTrack] = useState<Track | null>(null);
  const categoryId = categories.find((c) => c.name === activeCategory)?._id;
  const userId = user?._id;

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const loadData = useCallback(async () => {
    const request = ++loadRequest.current;
    if (!userId) {
      setTracks([]); setPlaylists([]); setCategoryFolders([]); setRootFolders([]);
      setLoadError(''); setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [trackRes, playlistRes] = await Promise.all([
        sidraApi.getTracks({
          category: activeCategory || 'All',
          q: debouncedQuery,
        }),
        sidraApi.getPlaylists(),
      ]);
      const directFolders = categoryId
        ? await sidraApi.getCategoryFolders(categoryId).then((r) => r.folders)
        : [];
      let folders: Folder[] = [];
      if (activeCategory) {
        const matchingPlaylists = playlistRes.playlists.filter(
          (pl) => pl.category === activeCategory
        );
        const folderArrays = await Promise.all(
          matchingPlaylists.map((pl) =>
            sidraApi
              .getPlaylistDetails(pl._id)
              .then((d) => d.folders)
              .catch(() => [] as Folder[])
          )
        );
        folders = folderArrays.flat();
      }
      if (request !== loadRequest.current) return;
      setTracks(trackRes.tracks);
      setPlaylists(playlistRes.playlists);
      setRootFolders(directFolders);
      setCategoryFolders(folders);
      setLoadError('');
    } catch (err) {
      if (request === loadRequest.current) setLoadError(err instanceof Error ? err.message : 'Could not load your library.');
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [userId, activeCategory, debouncedQuery, categoryId]);

  useEffect(() => {
    void loadData();
    const requests = loadRequest;
    return () => { requests.current++; };
  }, [loadData]);

  const handleOpenPlaylist = async (pl: Playlist) => {
    try {
      setLoading(true);
      const res = await sidraApi.getPlaylistDetails(pl._id);
      setOpenedPlaylist(res.playlist);
      setPlaylistFolders(res.folders);
      setPlaylistTracks(res.tracks);
      setOpenedFolder(null);
      return true;
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to open playlist');
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleUploadMp3 = () => {
    if (activeCategory) void uploadMp3(activeCategory);
    else setImportPickerOpen(true);
  };

  const uploadMp3 = async (selectedCategory: string) => {
    setImportPickerOpen(false);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['audio/*', 'audio/mpeg'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets[0]) return;

      const asset = picked.assets[0];
      setUploading(true);
      const res = await sidraApi.uploadTrack({
        audio: {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'audio/mpeg',
        },
        category: selectedCategory,
        playlistId: openedPlaylist?._id,
        folderId: openedFolder?._id ?? rootFolder?._id,
      });

      const addToView = (track: Track) => {
        const upsert = (list: Track[]) => list.some((t) => t._id === track._id)
          ? list.map((t) => t._id === track._id ? track : t) : [track, ...list];
        if (openedPlaylist) setPlaylistTracks(upsert);
        else setTracks(upsert);
      };
      if (res.duplicate && !res.placed) {
        const playlistId = openedPlaylist?._id ?? null;
        const folderId = openedFolder?._id ?? rootFolder?._id ?? null;
        const samePlace = res.track.category === selectedCategory
          && (res.track.playlistId || null) === playlistId && (res.track.folderId || null) === folderId;
        if (samePlace) {
          addToView(res.track);
          Alert.alert('Already in SIDRA', 'This audio is already in this collection.');
        } else {
          Alert.alert('Already in SIDRA', 'Move the existing audio here?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Move here', onPress: async () => {
              try {
                const { track } = await sidraApi.updateTrack(res.track._id, { category: selectedCategory, playlistId, folderId });
                addToView(track);
                syncUpdatedTrack(track);
                void refreshCategories();
              } catch (err) { Alert.alert('Could not move audio', err instanceof Error ? err.message : 'Please try again.'); }
            } },
          ]);
        }
      } else {
        addToView(res.track);
        Alert.alert('Added to SIDRA', `"${res.track.title}" is ready to play.`);
      }
      void refreshCategories();
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Could not upload MP3');
    } finally {
      setUploading(false);
    }
  };

  const handleBack = useCallback(() => {
    if (rootFolder) {
      setRootFolder(null);
    } else if (openedFolder) {
      setOpenedFolder(null);
    } else if (openedPlaylist) {
      setOpenedPlaylist(null);
      setPlaylistFolders([]);
      setPlaylistTracks([]);
    } else if (activeCategory) {
      setActiveCategory(null);
      setSearchQuery('');
    }
  }, [rootFolder, openedFolder, openedPlaylist, activeCategory]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (armedName) { clearArmed(); return true; }
      if (rootFolder || openedFolder || openedPlaylist || activeCategory) { handleBack(); return true; }
      return false;
    });
    return () => subscription.remove();
  }, [armedName, clearArmed, rootFolder, openedFolder, openedPlaylist, activeCategory, handleBack]);

  const firstName = user?.displayName?.split(' ')[0] || 'Listener';
  const matchingPlaylists = activeCategory
    ? playlists.filter((pl) => pl.category === activeCategory)
    : [];

  const visibleTracks = rootFolder
    ? tracks.filter((t) => t.folderId === rootFolder._id)
    : openedPlaylist
    ? openedFolder
      ? playlistTracks.filter((t) => t.folderId === openedFolder._id)
      : playlistTracks.filter((t) => !t.folderId)
    : activeCategory ? tracks.filter((t) => !t.folderId && !t.playlistId) : tracks;

  const headerTitle = rootFolder?.name ?? (openedFolder
    ? openedFolder.name
    : openedPlaylist
      ? openedPlaylist.title
      : activeCategory);

  const createInCollection = async () => {
    if (!activeCategory || !createKind || !createName.trim()) return;
    setCreating(true);
    try {
      if (createKind === 'playlist') {
        const { playlist } = await sidraApi.createPlaylist({ title: createName.trim(), category: activeCategory });
        setPlaylists((prev) => [playlist, ...prev]);
      } else if (openedPlaylist) {
        const { folder } = await sidraApi.createFolder(openedPlaylist._id, { name: createName.trim() });
        setPlaylistFolders((prev) => [...prev, folder]);
      } else if (categoryId) {
        const { folder } = await sidraApi.createCategoryFolder(categoryId, createName.trim());
        setRootFolders((prev) => [...prev, folder]);
      } else {
        throw new Error('Category is still loading. Please try again.');
      }
      setCreateKind(null);
      setCreateName('');
    } catch (err) {
      Alert.alert('Could not create', err instanceof Error ? err.message : 'Please try again.');
    } finally { setCreating(false); }
  };

  const showCreate = (kind: 'playlist' | 'folder') => { setCreateName(''); setCreateKind(kind); };

  const confirmDelete = (kind: 'playlist' | 'folder', id: string, name: string) => {
    confirmTyped({ kind, name, action: async () => {
      if (kind === 'playlist') {
        await sidraApi.deletePlaylist(id);
        setPlaylists((prev) => prev.filter((p) => p._id !== id));
        setCategoryFolders((prev) => prev.filter((f) => f.playlistId !== id));
        if (openedPlaylist?._id === id) {
          setOpenedPlaylist(null); setOpenedFolder(null); setPlaylistFolders([]); setPlaylistTracks([]);
        }
      } else {
        await sidraApi.deleteFolder(id);
        setRootFolders((prev) => prev.filter((f) => f._id !== id));
        setCategoryFolders((prev) => prev.filter((f) => f._id !== id));
        setPlaylistFolders((prev) => prev.filter((f) => f._id !== id));
        setPlaylistTracks((prev) => prev.map((t) => t.folderId === id ? { ...t, folderId: null } : t));
        if (openedFolder?._id === id) setOpenedFolder(null);
        if (rootFolder?._id === id) setRootFolder(null);
      }
      await loadData();
      void refreshCategories();
    } });
  };

  const moveTrackToTrash = (track: Track) => {
    Alert.alert('Move to Trash?', `“${track.title}” can be restored from Trash.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Move to Trash', onPress: async () => {
        try {
          await sidraApi.deleteTrack(track._id);
          if (currentTrack?._id === track._id) await dismissPlayer();
          setTracks((prev) => prev.filter((t) => t._id !== track._id));
          setPlaylistTracks((prev) => prev.filter((t) => t._id !== track._id));
          void refreshCategories();
        } catch (err) { Alert.alert('Could not move audio', err instanceof Error ? err.message : 'Please try again.'); }
      } },
    ]);
  };

  return (
    <View className="flex-1 bg-obsidian">
      {/* Minimal Top Navbar */}
      <View className="flex-row items-center justify-between bg-obsidian px-5 py-3">
        {headerTitle ? (
          <Holdable itemName={headerTitle} onPress={handleBack}
            onDelete={rootFolder ? () => confirmDelete('folder', rootFolder._id, rootFolder.name)
              : openedFolder ? () => confirmDelete('folder', openedFolder._id, openedFolder.name)
              : openedPlaylist ? () => confirmDelete('playlist', openedPlaylist._id, openedPlaylist.title) : undefined}
            className="flex-1 flex-row items-center pr-3">
            <View className="h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-card">
              <ArrowLeft size={18} color="#F4F1FF" />
            </View>
            <Text
              numberOfLines={1}
              className="ml-3 flex-1 font-display text-xl tracking-[2px] text-ivory"
            >
              {headerTitle}
            </Text>
          </Holdable>
        ) : (
          <View className="flex-row items-center">
            <ArabicLogo />
          </View>
        )}

        <FeedbackButton
          onPress={() => setSidebarOpen(true)}
          className="h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-card"
        >
          {uploading ? (
            <ActivityIndicator size="small" color="#C2B5FF" />
          ) : (
            <Menu size={20} color="#F4F1FF" />
          )}
        </FeedbackButton>
      </View>

      <ScrollView
        scrollEnabled={!armedName}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 150 }}
        refreshControl={
          <RefreshControl refreshing={loading} onRefresh={loadData} tintColor="#C2B5FF" />
        }
      >
        {loadError ? (
          <View className="mx-5 mt-4 rounded-2xl border border-rose-400/35 bg-card p-4">
            <Text className="font-sans-bold text-sm text-ivory">Could not refresh your library</Text>
            <Text className="mt-1 font-sans text-xs text-mist">{loadError}</Text>
            <FeedbackButton onPress={() => void loadData()} className="mt-3 self-start rounded-full bg-crimson/20 px-4 py-2">
              <Text className="font-sans-semibold text-xs text-ivory">Try again</Text>
            </FeedbackButton>
          </View>
        ) : null}
        {/* Search Bar at Top (shown on Home and Category view) */}
        {!openedPlaylist && !rootFolder ? (
          <View className="px-5 pt-4">
            <View className="flex-row items-center rounded-2xl border border-white/10 bg-card/80 px-4 py-3">
              <Search size={18} color="#A9B3CA" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search audio, reciters..."
                placeholderTextColor="#69748D"
                className="ml-3 flex-1 font-sans text-sm text-ivory"
              />
              {searchQuery.length > 0 ? (
                <FeedbackButton onPress={() => setSearchQuery('')}>
                  <X size={16} color="#A9B3CA" />
                </FeedbackButton>
              ) : null}
            </View>
          </View>
        ) : null}

        {openedPlaylist ? (
          /* Inside a Playlist opened from a Category Page */
          <View className="px-5 pt-5">
            <View className="mb-6 overflow-hidden rounded-3xl border border-white/15">
              <LinearGradient colors={['#34305A', '#244448', '#172838']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 150 }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -10, top: 0, bottom: 0, width: '45%' }}>
                  <HeroArtwork />
                </View>
                <View className="items-start justify-center px-5 py-5">
                  <Text className="font-sans-semibold text-[10px] tracking-[1.5px] text-crimson-bright">
                    {openedFolder ? 'FOLDER' : 'PLAYLIST'}
                  </Text>
                  <Text numberOfLines={2} style={{ maxWidth: '62%' }} className="mt-1 font-sans-bold text-xl text-ivory">
                    {openedFolder?.name ?? openedPlaylist.title}
                  </Text>
                  {visibleTracks.length > 0 ? (
                    <FeedbackButton onPress={() => playTrack(visibleTracks[0], visibleTracks)}
                      className="mt-3 flex-row items-center rounded-full border border-white/20 bg-white/10 px-3 py-2">
                      <Play size={13} color="#F4F1FF" fill="#F4F1FF" />
                      <Text className="ml-2 font-sans-semibold text-xs text-ivory">Play all</Text>
                    </FeedbackButton>
                  ) : null}
                </View>
              </LinearGradient>
            </View>
            {!openedFolder ? (
              <CollectionActions onFolder={() => showCreate('folder')} onAudio={handleUploadMp3} />
            ) : <CollectionActions onAudio={handleUploadMp3} />}
            {!openedFolder && playlistFolders.length > 0 ? (
              <View className="mb-5">
                <Text className="mb-2.5 font-sans-bold text-sm uppercase tracking-wider text-mist">
                  Folders ({playlistFolders.length})
                </Text>
                <View className="gap-2.5">
                  {playlistFolders.map((folder) => {
                    const fCover = resolveMediaUrl(folder.coverImageUrl);
                    const count = playlistTracks.filter((t) => t.folderId === folder._id).length;
                    return (
                      <Holdable
                        key={folder._id}
                        itemName={folder.name} onDelete={() => confirmDelete('folder', folder._id, folder.name)}
                        onPress={() => setOpenedFolder(folder)}
                        className="flex-row items-center rounded-2xl border border-crimson/25 bg-elevated p-3"
                      >
                        {fCover ? (
                          <Image source={{ uri: fCover }} className="h-12 w-12 rounded-xl bg-card" />
                        ) : (
                          <View className="h-12 w-12 items-center justify-center rounded-xl bg-crimson/20">
                            <FolderIcon size={22} color="#C2B5FF" />
                          </View>
                        )}
                        <View className="ml-3 flex-1">
                          <Text className="font-sans-bold text-sm text-ivory">{folder.name}</Text>
                          {count > 0 ? (
                            <Text className="font-sans text-xs text-mist">{count} tracks</Text>
                          ) : null}
                        </View>
                      </Holdable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {visibleTracks.length > 0 ? (
              <Text className="mb-3 font-sans-bold text-sm uppercase tracking-wider text-mist">
                Audio Tracks ({visibleTracks.length})
              </Text>
            ) : null}
          </View>
        ) : rootFolder ? (
          <View className="px-5 pt-5">
            <View className="overflow-hidden rounded-3xl border border-white/15">
              <LinearGradient colors={['#34305A', '#244448', '#172838']} style={{ minHeight: 145 }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -10, top: 0, bottom: 0, width: '45%' }}>
                  <HeroArtwork />
                </View>
                <View className="items-start justify-center px-5 py-5">
                  <Text className="font-sans-semibold text-[10px] tracking-[1.5px] text-crimson-bright">FOLDER</Text>
                  <Text numberOfLines={2} style={{ maxWidth: '62%' }} className="mt-1 font-sans-bold text-xl text-ivory">{rootFolder.name}</Text>
                  <Text className="mt-1 font-sans text-xs text-mist">{visibleTracks.length} tracks</Text>
                </View>
              </LinearGradient>
            </View>
            <CollectionActions onAudio={handleUploadMp3} />
            {visibleTracks.length > 0 ? (
              <FeedbackButton onPress={() => playTrack(visibleTracks[0], visibleTracks)} className="mb-3 flex-row items-center self-start rounded-full bg-crimson px-4 py-2">
                <Play size={14} color="#FFFFFF" fill="#FFFFFF" />
                <Text className="ml-2 font-sans-bold text-xs text-white">Play folder</Text>
              </FeedbackButton>
            ) : <Text className="mb-4 font-sans text-sm text-mist">Add audio to this folder to get started.</Text>}
          </View>
        ) : activeCategory ? (
          /* Dedicated Category Page: Clickable Playlists, Folders & Tracks */
          <View className="px-5 pt-5">
            <View style={{ borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(203,190,255,0.24)' }}>
              <LinearGradient colors={categories.find((card) => card.name === activeCategory)
                ? categoryColors(categories.find((card) => card.name === activeCategory)!)
                : gradients.iris}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ minHeight: 182 }}>
                <View pointerEvents="none" style={{ position: 'absolute', right: -12, top: 0, bottom: 0, width: '51%', opacity: 0.9 }}>
                  <HeroArtwork />
                </View>
                <LinearGradient pointerEvents="none" colors={['rgba(22,31,48,0.7)', 'rgba(22,31,48,0)']}
                  start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
                  style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '60%' }} />
                <View className="items-start justify-center px-5 py-5">
                  <View className="mb-2 rounded-full border border-white/20 bg-white/10 px-3 py-1">
                    <Text className="font-sans-semibold text-[10px] tracking-[1.5px] text-crimson-bright">COLLECTION</Text>
                  </View>
                  <Text style={{ maxWidth: '60%' }} className="font-sans-bold text-2xl text-ivory">{activeCategory}</Text>
                  <Text className="mt-1 font-sans text-xs text-mist">{tracks.length} audio tracks</Text>
                  {tracks.length > 0 ? (
                    <FeedbackButton onPress={() => playTrack(tracks[0], tracks)}
                      className="mt-3 flex-row items-center rounded-full border border-white/20 bg-white/10 px-3 py-2">
                      <Play size={13} color="#F4F1FF" fill="#F4F1FF" />
                      <Text className="ml-2 font-sans-semibold text-xs text-ivory">Play collection</Text>
                    </FeedbackButton>
                  ) : null}
                </View>
              </LinearGradient>
            </View>
            <CollectionActions onPlaylist={() => showCreate('playlist')} onFolder={() => showCreate('folder')} onAudio={handleUploadMp3} />

            {matchingPlaylists.length > 0 ? (
              <View className="mt-5">
                <Text className="mb-3 font-sans-bold text-lg text-ivory">
                  Playlists
                </Text>
                <ScrollView horizontal scrollEnabled={!armedName} showsHorizontalScrollIndicator={false}>
                  <View className="flex-row gap-3">
                    {matchingPlaylists.map((pl) => {
                      const plCover = resolveMediaUrl(pl.coverImageUrl);
                      return (
                        <View key={pl._id} className="relative">
                        <Holdable itemName={pl.title} onDelete={() => confirmDelete('playlist', pl._id, pl.title)}
                          onPress={() => handleOpenPlaylist(pl)}
                          className="w-40 overflow-hidden rounded-2xl border border-white/10 bg-card p-2.5"
                        >
                          {plCover ? (
                            <Image
                              source={{ uri: plCover }}
                              className="h-24 w-full rounded-xl bg-void"
                            />
                          ) : (
                            <LinearGradient colors={['#34305A', '#244448']} style={{ height: 104, borderRadius: 12, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                              <CardArtwork color="#C2B5FF" />
                            </LinearGradient>
                          )}
                          <Text numberOfLines={1} className="mt-2 font-sans-bold text-xs text-ivory">
                            {pl.title}
                          </Text>
                          {pl.trackCount && pl.trackCount > 0 ? (
                            <Text className="font-sans text-[11px] text-mist">
                              {pl.trackCount} tracks
                            </Text>
                          ) : null}
                        </Holdable>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            ) : null}

            {rootFolders.length > 0 || categoryFolders.length > 0 ? (
              <View className="mt-5">
                <Text className="mb-3 font-sans-bold text-lg text-ivory">
                  Folders
                </Text>
                <View className="flex-row flex-wrap gap-2.5">
                  {rootFolders.map((folder) => (
                    <View key={folder._id} className="flex-row items-center rounded-2xl border border-white/10 bg-card pr-1">
                      <Holdable itemName={folder.name} onDelete={() => confirmDelete('folder', folder._id, folder.name)}
                        onPress={() => { setSearchQuery(''); setRootFolder(folder); }}
                        className="flex-row items-center px-3 py-2.5">
                        <FolderIcon size={16} color="#C2B5FF" />
                        <Text className="ml-2 font-sans-semibold text-xs text-ivory">{folder.name}</Text>
                      </Holdable>
                    </View>
                  ))}
                  {categoryFolders.map((folder) => {
                    const fCover = resolveMediaUrl(folder.coverImageUrl);
                    return (
                      <View key={folder._id} className="flex-row items-center rounded-2xl border border-white/10 bg-card pr-1">
                      <Holdable itemName={folder.name} onDelete={() => confirmDelete('folder', folder._id, folder.name)}
                        onPress={() => {
                          const parentPl = matchingPlaylists.find(
                            (p) => p._id === folder.playlistId
                          );
                          if (parentPl) {
                            void handleOpenPlaylist(parentPl).then((opened) => { if (opened) setOpenedFolder(folder); });
                          }
                        }}
                        className="flex-row items-center px-3 py-2.5"
                      >
                        {fCover ? (
                          <Image source={{ uri: fCover }} className="h-7 w-7 rounded-lg" />
                        ) : (
                          <FolderIcon size={16} color="#C2B5FF" />
                        )}
                        <Text className="ml-2 font-sans-semibold text-xs text-ivory">
                          {folder.name}
                        </Text>
                        <ChevronRight size={14} color="#A9B3CA" />
                      </Holdable>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {visibleTracks.length > 0 ? (
              <Text className="mb-1 mt-6 font-sans-bold text-lg text-ivory">
                Audio tracks
              </Text>
            ) : null}
            {!loading && !visibleTracks.length && !matchingPlaylists.length && !categoryFolders.length && !rootFolders.length ? (
              <View className="mt-5 items-center rounded-3xl border border-white/10 bg-card px-5 py-7">
                <Text className="font-sans-bold text-base text-ivory">{searchQuery ? 'No matching audio' : 'No audio here yet'}</Text>
                <Text className="mt-1 text-center font-sans text-xs text-mist">
                  {searchQuery ? 'Try a different search in this collection.' : 'Add an MP3 to start this collection.'}
                </Text>
                <FeedbackButton onPress={searchQuery ? () => setSearchQuery('') : handleUploadMp3}
                  className="mt-4 flex-row items-center rounded-full border border-crimson/40 bg-crimson/20 px-4 py-2">
                  {searchQuery ? <X size={15} color="#C2B5FF" /> : <Plus size={15} color="#C2B5FF" />}
                  <Text className="ml-2 font-sans-semibold text-xs text-ivory">{searchQuery ? 'Clear search' : 'Add MP3'}</Text>
                </FeedbackButton>
              </View>
            ) : null}
          </View>
        ) : (
          /* Home Landing Page: Greeting + Browse by Category 2-Column Grid */
          <>
            <View className="px-5 pt-5">
              <View style={{ borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(203,190,255,0.24)' }}>
                <LinearGradient colors={['#282644', '#244448', '#172838']}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View pointerEvents="none" style={{ position: 'absolute', right: -14, top: 0, height: 158, width: '41%', opacity: 0.85 }}>
                    <HeroArtwork />
                  </View>
                  <LinearGradient pointerEvents="none" colors={['rgba(40,38,68,0.55)', 'rgba(40,38,68,0)']}
                    start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }}
                    style={{ position: 'absolute', left: 0, top: 0, height: 158, width: '62%' }} />
                  <View className="items-start px-5 py-5">
                    <View className="mb-3 rounded-full border border-white/20 bg-white/10 px-3 py-1">
                      <Text className="font-sans-semibold text-[10px] tracking-[1.5px] text-crimson-bright">SIDRA AUDIO</Text>
                    </View>
                    <Text style={{ maxWidth: '62%' }} className="font-sans-bold text-3xl leading-9 text-ivory">Your audio sanctuary</Text>
                    <Text className="mt-4 font-sans text-sm leading-5 text-ivory/80">
                      A personal space to collect, organize and listen to your devotional audio.
                    </Text>
                    <Text className="mt-2 font-sans-medium text-xs text-mist">Salamun Alakium, {firstName}</Text>
                    <View className="mt-4 flex-row flex-wrap gap-2">
                      <FeedbackButton onPress={() => onNavigateTab?.('library')}
                        className="flex-row items-center rounded-full bg-crimson px-4 py-2.5">
                        <LayoutGrid size={16} color="#FFFFFF" />
                        <Text className="ml-2 font-sans-bold text-xs text-white">Browse categories</Text>
                      </FeedbackButton>
                      <FeedbackButton onPress={() => onNavigateTab?.('converter')}
                        className="rounded-full border border-white/25 bg-white/10 px-4 py-2.5">
                        <Text className="font-sans-semibold text-xs text-ivory">Open studio</Text>
                      </FeedbackButton>
                    </View>
                  </View>
                </LinearGradient>
              </View>
              <Text className="mb-3 mt-6 font-sans-bold text-xl text-ivory">What you can do</Text>
              {[
                { title: 'Organize collections', detail: 'Create categories with your own icons and colors.', icon: LayoutGrid, action: () => onNavigateTab?.('library') },
                { title: 'Listen your way', detail: 'Play audio, seek, repeat and follow lyrics.', icon: Headphones, action: () => tracks[0] ? playTrack(tracks[0], tracks) : handleUploadMp3() },
                { title: 'Convert video to audio', detail: 'Turn a video link or local file into MP3.', icon: Wand2, action: () => onNavigateTab?.('converter') },
              ].map((feature) => {
                const Icon = feature.icon;
                return (
                  <FeedbackButton key={feature.title} onPress={feature.action}
                    className="mb-2 flex-row items-center rounded-2xl border border-white/10 bg-card p-3">
                    <View className="h-10 w-10 items-center justify-center rounded-xl bg-crimson/20">
                      <Icon size={19} color="#C2B5FF" />
                    </View>
                    <View className="ml-3 flex-1">
                      <Text className="font-sans-bold text-sm text-ivory">{feature.title}</Text>
                      <Text className="mt-0.5 font-sans text-xs text-mist">{feature.detail}</Text>
                    </View>
                    <ChevronRight size={17} color="#A9B3CA" />
                  </FeedbackButton>
                );
              })}
              <FeedbackButton onPress={handleUploadMp3} className="mt-2 flex-row items-center self-start rounded-full border border-white/15 px-3 py-2">
                <Upload size={15} color="#C2B5FF" />
                <Text className="ml-2 font-sans-semibold text-xs text-ivory">Import audio</Text>
              </FeedbackButton>
            </View>

            <View className="mt-7 px-5">
              <View className="mb-4 flex-row items-center justify-between">
                <Text className="font-sans-bold text-xl text-ivory">Your categories</Text>
                <FeedbackButton onPress={() => onNavigateTab?.('library')}>
                  <Text className="font-sans-semibold text-xs text-crimson-bright">Manage</Text>
                </FeedbackButton>
              </View>
              <View className="flex-row flex-wrap justify-between">
                {categories.map((card) => {
                  return (
                    <FeedbackButton key={card._id} activeOpacity={0.8} onPress={() => setActiveCategory(card.name)}
                      style={{ width: '48.2%', marginBottom: 12 }}>
                      <LinearGradient colors={categoryColors(card)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                        style={{ height: 108, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(230,228,255,0.15)', overflow: 'hidden' }}>
                        <View pointerEvents="none" style={{ position: 'absolute', right: -20, top: -6, opacity: 0.42 }}>
                          <CardArtwork color="#D5C9EF" />
                        </View>
                        <View className="flex-1 justify-end px-3.5 py-3">
                          <View className="mb-2 h-7 w-7 items-center justify-center rounded-lg border border-white/20 bg-white/10">
                            <CategoryGlyph icon={card.icon} size={15} color="#EEE8FF" />
                          </View>
                          <Text numberOfLines={1} className="font-sans-bold text-base text-ivory">{card.name}</Text>
                        </View>
                      </LinearGradient>
                    </FeedbackButton>
                  );
                })}
              </View>
              {!categories.length ? (
                <FeedbackButton onPress={() => { void refreshCategories(); onNavigateTab?.('library'); }}>
                  <Text className="font-sans-semibold text-sm text-crimson-bright">Manage your categories</Text>
                </FeedbackButton>
              ) : null}
            </View>

            {visibleTracks.length > 0 ? (
              <View className="mt-4 px-5">
                <Text className="mb-3 font-sans-bold text-base tracking-wide text-ivory">
                  Recent Audio
                </Text>
              </View>
            ) : null}
          </>
        )}

        {/* Track List (only rendered when there are tracks) */}
        {visibleTracks.length > 0 ? (
          <View className="px-5">
            {visibleTracks.map((item) => {
              const isCurrent = currentTrack?._id === item._id;
              const coverUri = resolveMediaUrl(item.coverImageUrl);
              const hasLyrics = Boolean(
                item.lyrics?.arabic ||
                  item.lyrics?.transliteration ||
                  item.lyrics?.translation ||
                  item.lyrics?.plainText
              );
              const hasReciter = Boolean(item.reciter && item.reciter !== 'Unknown Reciter');

              return (
                <Holdable
                  key={item._id}
                  itemName={item.title} onDelete={() => moveTrackToTrash(item)}
                  onPress={() => playTrack(item, visibleTracks)}
                  className={activeCategory || openedPlaylist
                    ? 'mb-1 flex-row items-center rounded-2xl border-b border-white/10 px-2 py-3 ' + (isCurrent ? 'bg-elevated' : '')
                    : 'mb-2.5 flex-row items-center rounded-2xl border p-3 ' + (isCurrent ? 'border-crimson/60 bg-elevated' : 'border-white/5 bg-card/90')}
                >
                  {coverUri ? (
                    <Image source={{ uri: coverUri }} className="h-12 w-12 rounded-xl bg-void" />
                  ) : (
                    <View className="h-12 w-12 items-center justify-center rounded-xl border border-crimson/30 bg-crimson/15">
                      <Disc3 size={22} color={isCurrent ? '#C2B5FF' : '#7562C6'} />
                    </View>
                  )}

                  <View className="ml-3 flex-1">
                    <Text
                      numberOfLines={1}
                      className={`font-sans-bold text-sm ${
                        isCurrent ? 'text-crimson-bright' : 'text-ivory'
                      }`}
                    >
                      {item.title}
                    </Text>
                    <View className="mt-0.5 flex-row items-center gap-2">
                      <Text className="font-sans-semibold text-[11px] text-crimson-bright/90">
                        {item.category}
                      </Text>
                      {hasReciter ? (
                        <>
                          <Text className="text-ash">•</Text>
                          <Text numberOfLines={1} className="flex-1 font-sans text-xs text-mist">
                            {item.reciter}
                          </Text>
                        </>
                      ) : null}
                    </View>
                  </View>

                  {hasLyrics ? (
                    <View className="mr-2 rounded-full bg-crimson/20 p-1.5">
                      <BookOpen size={13} color="#C2B5FF" />
                    </View>
                  ) : null}

                  <FeedbackButton
                    onPress={() => setEditingTrack(item)}
                    className="rounded-full p-2"
                  >
                    <MoreVertical size={18} color="#A9B3CA" />
                  </FeedbackButton>
                </Holdable>
              );
            })}
          </View>
        ) : null}
      </ScrollView>

      <Modal visible={Boolean(createKind)} transparent animationType="slide" onRequestClose={() => { if (!creating) setCreateKind(null); }}>
        <View className="flex-1 justify-end bg-black/65">
          <View className="rounded-t-[28px] border border-white/15 bg-void px-5 pb-7 pt-5">
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="font-sans-bold text-xl text-ivory">{createKind === 'playlist' ? 'New playlist' : 'New folder'}</Text>
              <FeedbackButton onPress={() => setCreateKind(null)} disabled={creating} accessibilityLabel="Close" className="rounded-full bg-card p-2">
                <X size={18} color="#A9B3CA" />
              </FeedbackButton>
            </View>
            <Text className="mb-3 font-sans text-xs text-mist">
              In {openedPlaylist?.title ?? activeCategory}
            </Text>
            <TextInput value={createName} onChangeText={setCreateName} maxLength={100}
              placeholder={createKind === 'playlist' ? 'Playlist name' : 'Folder name'} placeholderTextColor="#8290AA"
              className="mb-4 rounded-2xl border border-white/10 bg-card px-4 py-3 font-sans text-sm text-ivory" />
            <FeedbackButton onPress={() => void createInCollection()} disabled={creating || !createName.trim()}
              className="items-center rounded-2xl bg-crimson py-3.5">
              {creating ? <ActivityIndicator color="#FFFFFF" /> : <Text className="font-sans-bold text-sm text-white">Create</Text>}
            </FeedbackButton>
          </View>
        </View>
      </Modal>

      <Modal visible={importPickerOpen} transparent animationType="slide" onRequestClose={() => setImportPickerOpen(false)}>
        <View className="flex-1 justify-end bg-black/65">
          <View className="max-h-[75%] rounded-t-[28px] border border-white/15 bg-void px-5 pb-6 pt-5">
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="font-sans-bold text-xl text-ivory">Import to category</Text>
              <FeedbackButton onPress={() => setImportPickerOpen(false)} accessibilityLabel="Close" className="rounded-full bg-card p-2">
                <X size={18} color="#A9B3CA" />
              </FeedbackButton>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[...new Set([...categories.map((c) => c.name), 'Uncategorized'])].map((name) => (
                <FeedbackButton key={name} onPress={() => void uploadMp3(name)}
                  className="mb-2 flex-row items-center rounded-2xl border border-white/10 bg-card px-4 py-3">
                  <Text className="flex-1 font-sans-semibold text-sm text-ivory">{name}</Text>
                  <ChevronRight size={17} color="#A9B3CA" />
                </FeedbackButton>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Hamburger Sidebar Drawer */}
      <Modal visible={sidebarOpen} transparent animationType="fade" onRequestClose={() => setSidebarOpen(false)}>
        <View className="flex-1 flex-row bg-black/70">
          <FeedbackButton
            activeOpacity={1}
            onPress={() => setSidebarOpen(false)}
            className="flex-1"
          />
          <View className="w-72 border-l border-crimson/35 bg-void px-5 pb-8 pt-12">
            <View className="mb-8 flex-row items-center justify-between border-b border-white/10 pb-4">
              <ArabicLogo />
              <FeedbackButton
                onPress={() => setSidebarOpen(false)}
                className="rounded-full bg-card p-2"
              >
                <X size={18} color="#A9B3CA" />
              </FeedbackButton>
            </View>

            <View className="gap-2.5">
              <FeedbackButton
                onPress={() => {
                  setSidebarOpen(false);
                  handleUploadMp3();
                }}
                className="flex-row items-center rounded-2xl bg-crimson px-4 py-3.5"
              >
                <Plus size={18} color="#FFFFFF" />
                <Text className="ml-3 font-sans-bold text-sm text-white">Add MP3</Text>
              </FeedbackButton>

              <FeedbackButton
                onPress={() => {
                  setSidebarOpen(false);
                  onNavigateTab?.('library');
                }}
                className="flex-row items-center rounded-2xl border border-white/10 bg-card px-4 py-3.5"
              >
                <LayoutGrid size={18} color="#C2B5FF" />
                <Text className="ml-3 font-sans-semibold text-sm text-ivory">Categories</Text>
              </FeedbackButton>

              <FeedbackButton
                onPress={() => {
                  setSidebarOpen(false);
                  onNavigateTab?.('converter');
                }}
                className="flex-row items-center rounded-2xl border border-white/10 bg-card px-4 py-3.5"
              >
                <Wand2 size={18} color="#C2B5FF" />
                <Text className="ml-3 font-sans-semibold text-sm text-ivory">
                  MP4 to MP3 Converter
                </Text>
              </FeedbackButton>

              <FeedbackButton
                onPress={() => { setSidebarOpen(false); onNavigateTab?.('trash'); }}
                className="flex-row items-center rounded-2xl border border-white/10 bg-card px-4 py-3.5"
              >
                <Trash2 size={18} color="#C2B5FF" />
                <Text className="ml-3 font-sans-semibold text-sm text-ivory">Trash bin</Text>
              </FeedbackButton>
              <FeedbackButton
                onPress={() => {
                  setSidebarOpen(false);
                  onNavigateTab?.('profile');
                }}
                className="flex-row items-center rounded-2xl border border-white/10 bg-card px-4 py-3.5"
              >
                <User size={18} color="#C2B5FF" />
                <Text className="ml-3 font-sans-semibold text-sm text-ivory">
                  Profile & Settings
                </Text>
              </FeedbackButton>
            </View>
          </View>
        </View>
      </Modal>

      <TrackActionModal
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
        onUpdated={(updated) => {
          void refreshCategories();
          setTracks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
          setPlaylistTracks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
          syncUpdatedTrack(updated);
        }}
      />
    </View>
  );
}
