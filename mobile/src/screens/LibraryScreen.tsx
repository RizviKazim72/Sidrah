import { FeedbackButton } from '../components/FeedbackButton';
/**
 * @file LibraryScreen.tsx
 * @description Playlists & Nested Folders organizer for SIDRA.
 * Users can:
 * - Create playlists with custom cover images from gallery/computer
 * - Open any playlist and create Folders inside it with custom cover images
 * - Upload MP3 files directly into a Playlist or Folder
 * - Play an entire Playlist or Folder queue
 */

import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  Disc3,
  Folder as FolderIcon,
  FolderPlus,
  ImagePlus,
  ListMusic,
  MoreVertical,
  Plus,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Image, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { TrackActionModal } from '../components/TrackActionModal';
import { useAuth } from '../context/AuthContext';
import { Holdable, useDeleteInteractions } from '../context/DeleteInteractionContext';
import { useCategories } from '../context/CategoryContext';
import { usePlayer } from '../context/PlayerContext';
import { resolveMediaUrl, sidraApi } from '../services/api';
import {
  Folder,
  PickedFile,
  Playlist,
  PlaylistCategory,
  Track,
} from '../types/sidra';

export function LibraryScreen({ onBack }: { onBack: () => void }) {
  const { confirmTyped, armedName } = useDeleteInteractions();
  const { user } = useAuth();
  const { categories } = useCategories();
  const { playTrack, syncUpdatedTrack, currentTrack, dismissPlayer } = usePlayer();

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [activePlaylist, setActivePlaylist] = useState<Playlist | null>(null);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [activeFolder, setActiveFolder] = useState<Folder | null>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);

  // Create Playlist Modal state
  const [showNewPlaylist, setShowNewPlaylist] = useState(false);
  const [plTitle, setPlTitle] = useState('');
  const [plCategory, setPlCategory] = useState<PlaylistCategory>('Mixed');
  const [plCover, setPlCover] = useState<PickedFile | undefined>();

  // Create Folder Modal state
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderCover, setFolderCover] = useState<PickedFile | undefined>();

  const [editingTrack, setEditingTrack] = useState<Track | null>(null);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeFolder) setActiveFolder(null);
      else if (activePlaylist) setActivePlaylist(null);
      else onBack();
      return true;
    });
    return () => subscription.remove();
  }, [activeFolder, activePlaylist, onBack]);

  const loadPlaylists = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const res = await sidraApi.getPlaylists();
      setPlaylists(res.playlists);
    } catch (err) {
      console.warn('[SIDRA Library] Load playlists error:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  const openPlaylist = async (pl: Playlist) => {
    try {
      setLoading(true);
      const res = await sidraApi.getPlaylistDetails(pl._id);
      setActivePlaylist(res.playlist);
      setFolders(res.folders);
      setTracks(res.tracks);
      setActiveFolder(null);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to open playlist');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPlaylists();
  }, [loadPlaylists]);

  const pickImage = async (): Promise<PickedFile | undefined> => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.85,
    });
    if (res.canceled || !res.assets[0]) return undefined;
    const asset = res.assets[0];
    return {
      uri: asset.uri,
      name: asset.fileName || `cover_${Date.now()}.jpg`,
      mimeType: asset.mimeType || 'image/jpeg',
    };
  };

  const handleCreatePlaylist = async () => {
    if (!plTitle.trim()) {
      Alert.alert('Required', 'Please enter a playlist name.');
      return;
    }
    try {
      setLoading(true);
      const res = await sidraApi.createPlaylist({
        title: plTitle.trim(),
        category: plCategory,
        cover: plCover,
      });
      setPlaylists((prev) => [res.playlist, ...prev]);
      setShowNewPlaylist(false);
      setPlTitle('');
      setPlCover(undefined);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create playlist');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateFolder = async () => {
    if (!activePlaylist || !folderName.trim()) {
      Alert.alert('Required', 'Please enter a folder name.');
      return;
    }
    try {
      setLoading(true);
      const res = await sidraApi.createFolder(activePlaylist._id, {
        name: folderName.trim(),
        cover: folderCover,
      });
      setFolders((prev) => [...prev, res.folder]);
      setShowNewFolder(false);
      setFolderName('');
      setFolderCover(undefined);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Could not create folder');
    } finally {
      setLoading(false);
    }
  };

  const handleAddMp3Here = async () => {
    if (!activePlaylist) return;
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['audio/*', 'audio/mpeg'],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    try {
      setLoading(true);
      const res = await sidraApi.uploadTrack({
        audio: {
          uri: asset.uri,
          name: asset.name,
          mimeType: asset.mimeType || 'audio/mpeg',
        },
        category: activePlaylist.category === 'Mixed' ? (categories[0]?.name ?? 'Uncategorized') : activePlaylist.category,
        playlistId: activePlaylist._id,
        folderId: activeFolder?._id,
      });
      setTracks((prev) =>
        prev.some((t) => t._id === res.track._id)
          ? prev.map((t) => (t._id === res.track._id ? res.track : t))
          : [res.track, ...prev]
      );
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Failed to upload MP3');
    } finally {
      setLoading(false);
    }
  };

  const handleDeletePlaylist = (pl: Playlist) => confirmTyped({
    kind: 'playlist', name: pl.title, action: async () => {
      await sidraApi.deletePlaylist(pl._id);
      setPlaylists((prev) => prev.filter((p) => p._id !== pl._id));
      if (activePlaylist?._id === pl._id) { setActivePlaylist(null); setActiveFolder(null); }
    },
  });

  const handleDeleteFolder = (folder: Folder) => confirmTyped({
    kind: 'folder', name: folder.name, action: async () => {
      await sidraApi.deleteFolder(folder._id);
      setFolders((prev) => prev.filter((f) => f._id !== folder._id));
      setTracks((prev) => prev.map((t) => t.folderId === folder._id ? { ...t, folderId: null } : t));
      if (activeFolder?._id === folder._id) setActiveFolder(null);
    },
  });

  const moveTrackToTrash = (track: Track) => Alert.alert('Move to Trash?', track.title, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Move to Trash', onPress: async () => {
      try {
        await sidraApi.deleteTrack(track._id);
        if (currentTrack?._id === track._id) await dismissPlayer();
        setTracks((prev) => prev.filter((t) => t._id !== track._id));
      }
      catch (err) { Alert.alert('Error', err instanceof Error ? err.message : 'Could not move audio.'); }
    } },
  ]);

  // Tracks visible in current view (playlist root vs inside a folder)
  const visibleTracks = activeFolder
    ? tracks.filter((t) => t.folderId === activeFolder._id)
    : tracks.filter((t) => !t.folderId);

  return (
    <View className="flex-1 bg-obsidian px-4 pt-4">
      {/* Header */}
      <View className="mb-4 flex-row items-center justify-between">
        {activePlaylist ? (
          <View className="flex-1 flex-row items-center">
            <FeedbackButton
              onPress={() => {
                if (activeFolder) setActiveFolder(null);
                else setActivePlaylist(null);
              }}
              className="mr-3 rounded-full bg-card p-2 border border-white/10"
            >
              <ArrowLeft size={18} color="#F4F1FF" />
            </FeedbackButton>
            <Holdable itemName={activeFolder?.name ?? activePlaylist.title}
              onDelete={() => activeFolder ? handleDeleteFolder(activeFolder) : handleDeletePlaylist(activePlaylist)}
              className="flex-1">
              <Text numberOfLines={1} className="font-sans-bold text-lg text-ivory">
                {activeFolder ? activeFolder.name : activePlaylist.title}
              </Text>
              <Text className="font-sans text-xs text-crimson-bright">
                {activeFolder ? `${activePlaylist.title} / Folder` : activePlaylist.category}
              </Text>
            </Holdable>
          </View>
        ) : (
          <View>
            <Text className="font-sans-bold text-2xl text-ivory">Playlists</Text>
            <Text className="font-sans text-xs text-mist">
              Organize by Surah, Dua, Ziyarah & Folders
            </Text>
          </View>
        )}

        {activePlaylist ? (
          <View className="flex-row gap-2">
            {!activeFolder ? (
              <FeedbackButton
                onPress={() => setShowNewFolder(true)}
                className="flex-row items-center rounded-full border border-crimson/50 bg-card px-3 py-2"
              >
                <FolderPlus size={15} color="#C2B5FF" />
                <Text className="ml-1 font-sans-semibold text-xs text-ivory">Folder</Text>
              </FeedbackButton>
            ) : null}
            <FeedbackButton
              onPress={handleAddMp3Here}
              className="flex-row items-center rounded-full bg-crimson px-3.5 py-2"
            >
              <Plus size={15} color="#FFF" />
              <Text className="ml-1 font-sans-bold text-xs text-white">MP3</Text>
            </FeedbackButton>
          </View>
        ) : (
          <FeedbackButton
            onPress={() => setShowNewPlaylist(true)}
            className="flex-row items-center rounded-full bg-crimson px-4 py-2.5"
          >
            <Plus size={16} color="#FFF" />
            <Text className="ml-1.5 font-sans-bold text-xs text-white">New Playlist</Text>
          </FeedbackButton>
        )}
      </View>

      {loading ? <ActivityIndicator color="#C2B5FF" className="my-4" /> : null}

      <ScrollView scrollEnabled={!armedName} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 140 }}>
        {!activePlaylist ? (
          /* Playlists Grid */
          playlists.length > 0 ? (
            <View className="gap-3">
              {playlists.map((pl) => {
                const coverUri = resolveMediaUrl(pl.coverImageUrl);
                return (
                  <Holdable
                    key={pl._id}
                    itemName={pl.title} onDelete={() => handleDeletePlaylist(pl)}
                    onPress={() => openPlaylist(pl)}
                    className="flex-row items-center rounded-2xl border border-white/10 bg-card p-3"
                  >
                    {coverUri ? (
                      <Image source={{ uri: coverUri }} className="h-16 w-16 rounded-xl bg-void" />
                    ) : (
                      <View className="h-16 w-16 items-center justify-center rounded-xl bg-crimson/20 border border-crimson/35">
                        <ListMusic size={26} color="#C2B5FF" />
                      </View>
                    )}

                    <View className="ml-3.5 flex-1">
                      <Text numberOfLines={1} className="font-sans-bold text-base text-ivory">
                        {pl.title}
                      </Text>
                      <Text className="mt-0.5 font-sans-semibold text-xs text-crimson-bright">
                        {pl.category}
                      </Text>
                      {(pl.folderCount || 0) > 0 || (pl.trackCount || 0) > 0 ? (
                        <Text className="mt-0.5 font-sans text-xs text-mist">
                          {[
                            (pl.folderCount || 0) > 0 ? `${pl.folderCount} folders` : '',
                            (pl.trackCount || 0) > 0 ? `${pl.trackCount} tracks` : '',
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </Text>
                      ) : null}
                    </View>

                  </Holdable>
                );
              })}
            </View>
          ) : null
        ) : (
          /* Inside Playlist: Folders + Tracks */
          <View>
            {!activeFolder && folders.length > 0 ? (
              <View className="mb-5">
                <Text className="mb-2.5 font-sans-semibold text-xs uppercase tracking-wider text-mist">
                  Folders
                </Text>
                <View className="gap-2.5">
                  {folders.map((folder) => {
                    const fCover = resolveMediaUrl(folder.coverImageUrl);
                    const count = tracks.filter((t) => t.folderId === folder._id).length;
                    return (
                      <Holdable
                        key={folder._id}
                        itemName={folder.name} onDelete={() => handleDeleteFolder(folder)}
                        onPress={() => setActiveFolder(folder)}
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
              <>
                <Text className="mb-2.5 font-sans-semibold text-xs uppercase tracking-wider text-mist">
                  Audio Tracks ({visibleTracks.length})
                </Text>
                {visibleTracks.map((t) => {
                  const tCover = resolveMediaUrl(t.coverImageUrl);
                  const hasReciter = Boolean(t.reciter && t.reciter !== 'Unknown Reciter');
                  return (
                    <Holdable
                      key={t._id}
                      itemName={t.title} onDelete={() => moveTrackToTrash(t)}
                      onPress={() => playTrack(t, visibleTracks)}
                      className="mb-2.5 flex-row items-center rounded-2xl border border-white/10 bg-card p-3"
                    >
                      {tCover ? (
                        <Image source={{ uri: tCover }} className="h-11 w-11 rounded-xl bg-void" />
                      ) : (
                        <View className="h-11 w-11 items-center justify-center rounded-xl bg-crimson/15">
                          <Disc3 size={20} color="#C2B5FF" />
                        </View>
                      )}
                      <View className="ml-3 flex-1">
                        <Text numberOfLines={1} className="font-sans-bold text-sm text-ivory">
                          {t.title}
                        </Text>
                        <Text className="font-sans text-xs text-mist">
                          {hasReciter ? `${t.category} • ${t.reciter}` : t.category}
                        </Text>
                      </View>
                      <FeedbackButton onPress={() => setEditingTrack(t)} className="p-2">
                        <MoreVertical size={17} color="#A9B3CA" />
                      </FeedbackButton>
                    </Holdable>
                  );
                })}
              </>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Create Playlist Modal */}
      <Modal visible={showNewPlaylist} transparent animationType="fade" onRequestClose={() => setShowNewPlaylist(false)}>
        <View className="flex-1 justify-end bg-black/80">
          <View className="rounded-t-3xl border-t border-crimson/40 bg-void px-5 pb-8 pt-5">
            <Text className="mb-4 font-sans-bold text-lg text-ivory">Create Playlist</Text>

            <TextInput
              value={plTitle}
              onChangeText={setPlTitle}
              placeholder="e.g. Muharram 1447 Nauhas"
              placeholderTextColor="#69748D"
              className="mb-3 rounded-xl border border-white/15 bg-card px-3.5 py-3 font-sans text-sm text-ivory"
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mb-4">
              <View className="flex-row gap-2">
                {(['Mixed', ...categories.map((category) => category.name)] as PlaylistCategory[]).map((cat) => (
                  <FeedbackButton
                    key={cat}
                    onPress={() => setPlCategory(cat)}
                    className={`rounded-full px-3.5 py-1.5 border ${
                      plCategory === cat
                        ? 'bg-crimson border-crimson-bright'
                        : 'bg-card border-white/10'
                    }`}
                  >
                    <Text className="font-sans-semibold text-xs text-ivory">{cat}</Text>
                  </FeedbackButton>
                ))}
              </View>
            </ScrollView>

            <FeedbackButton
              onPress={async () => {
                const img = await pickImage();
                if (img) setPlCover(img);
              }}
              className="mb-4 flex-row items-center justify-center rounded-xl border border-dashed border-crimson/50 bg-card py-3.5"
            >
              <ImagePlus size={18} color="#C2B5FF" />
              <Text className="ml-2 font-sans-semibold text-xs text-ivory">
                {plCover ? `Selected: ${plCover.name}` : 'Pick Cover Image from Gallery'}
              </Text>
            </FeedbackButton>

            <View className="flex-row gap-3">
              <FeedbackButton
                onPress={() => setShowNewPlaylist(false)}
                className="flex-1 items-center rounded-xl bg-card py-3.5"
              >
                <Text className="font-sans-semibold text-sm text-mist">Cancel</Text>
              </FeedbackButton>
              <FeedbackButton
                onPress={handleCreatePlaylist}
                className="flex-1 items-center rounded-xl bg-crimson py-3.5"
              >
                <Text className="font-sans-bold text-sm text-white">Create</Text>
              </FeedbackButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create Folder Modal */}
      <Modal visible={showNewFolder} transparent animationType="fade" onRequestClose={() => setShowNewFolder(false)}>
        <View className="flex-1 justify-end bg-black/80">
          <View className="rounded-t-3xl border-t border-crimson/40 bg-void px-5 pb-8 pt-5">
            <Text className="mb-4 font-sans-bold text-lg text-ivory">New Folder in Playlist</Text>

            <TextInput
              value={folderName}
              onChangeText={setFolderName}
              placeholder="e.g. Nadeem Sarwar, Ashura Special"
              placeholderTextColor="#69748D"
              className="mb-4 rounded-xl border border-white/15 bg-card px-3.5 py-3 font-sans text-sm text-ivory"
            />

            <FeedbackButton
              onPress={async () => {
                const img = await pickImage();
                if (img) setFolderCover(img);
              }}
              className="mb-4 flex-row items-center justify-center rounded-xl border border-dashed border-crimson/50 bg-card py-3.5"
            >
              <ImagePlus size={18} color="#C2B5FF" />
              <Text className="ml-2 font-sans-semibold text-xs text-ivory">
                {folderCover ? `Selected: ${folderCover.name}` : 'Pick Folder Cover Image'}
              </Text>
            </FeedbackButton>

            <View className="flex-row gap-3">
              <FeedbackButton
                onPress={() => setShowNewFolder(false)}
                className="flex-1 items-center rounded-xl bg-card py-3.5"
              >
                <Text className="font-sans-semibold text-sm text-mist">Cancel</Text>
              </FeedbackButton>
              <FeedbackButton
                onPress={handleCreateFolder}
                className="flex-1 items-center rounded-xl bg-crimson py-3.5"
              >
                <Text className="font-sans-bold text-sm text-white">Create Folder</Text>
              </FeedbackButton>
            </View>
          </View>
        </View>
      </Modal>

      <TrackActionModal
        track={editingTrack}
        onClose={() => setEditingTrack(null)}
        onUpdated={(updated) => {
          setTracks((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
          syncUpdatedTrack(updated);
        }}
      />
    </View>
  );
}
