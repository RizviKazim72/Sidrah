import { FeedbackButton } from './src/components/FeedbackButton';
/**
 * @file App.tsx
 * @description Root entry point for the SIDRA (سِدْرَة) React Native application.
 * Loads custom typography (Cinzel, Plus Jakarta Sans, Amiri), wraps global Auth & Player
 * contexts, and renders the 4-tab obsidian-and-crimson interface with MiniPlayer & FullPlayer.
 */

import './global.css';

import { Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';
import { Cinzel_700Bold } from '@expo-google-fonts/cinzel';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { BlurTargetView, BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowLeft, LayoutGrid, Home, User, Wand2 } from 'lucide-react-native';
import { cssInterop } from 'nativewind';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { FullPlayerModal } from './src/components/FullPlayerModal';
import { ArabicLogo } from './src/components/ArabicLogo';
import { MiniPlayer } from './src/components/MiniPlayer';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CategoryProvider, useCategories } from './src/context/CategoryContext';
import { DeleteInteractionProvider, useDeleteInteractions } from './src/context/DeleteInteractionContext';
import { PlayerProvider, usePlayer } from './src/context/PlayerContext';
import { ConverterScreen } from './src/screens/ConverterScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { CategoriesScreen } from './src/screens/CategoriesScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { TrashScreen } from './src/screens/TrashScreen';

cssInterop(LinearGradient, { className: 'style' });

type TabKey = 'home' | 'library' | 'playlists' | 'converter' | 'profile' | 'trash';

function SidraShell() {
  const { user, isLoading, sessionError, retrySession, signOut } = useAuth();
  const { armedName, clear: clearArmed } = useDeleteInteractions();
  const { setSkipSeconds } = usePlayer();
  const { refresh: refreshCategories } = useCategories();
  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [homeCategory, setHomeCategory] = useState<string | null>(null);
  const navigate = (tab: TabKey) => {
    setHomeCategory(null);
    setActiveTab(tab);
    if (tab === 'library') void refreshCategories();
  };
  const blurTarget = React.useRef<React.ComponentRef<typeof View> | null>(null);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (armedName) { clearArmed(); return true; }
      if (activeTab === 'home' || activeTab === 'playlists') return false;
      setHomeCategory(null);
      setActiveTab(activeTab === 'trash' ? 'profile' : 'home');
      return true;
    });
    return () => subscription.remove();
  }, [activeTab, armedName, clearArmed]);

  useEffect(() => {
    if (user?.preferredSkipSeconds) {
      setSkipSeconds(user.preferredSkipSeconds);
    }
  }, [user?.preferredSkipSeconds, setSkipSeconds]);

  if (isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-obsidian">
        <Text className="font-display text-3xl tracking-[4px] text-ivory">SIDRA</Text>
        <ArabicLogo compact />
        <ActivityIndicator color="#C2B5FF" className="mt-6" />
      </View>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-obsidian" edges={['top', 'bottom']}>
      {sessionError ? (
        <View className="mx-4 mb-2 rounded-2xl border border-crimson/40 bg-card p-3">
          <Text className="font-sans text-xs text-ivory">{sessionError}</Text>
          <View className="mt-2 flex-row gap-3">
            <FeedbackButton onPress={() => void retrySession()}><Text className="font-sans-semibold text-xs text-crimson-bright">Retry</Text></FeedbackButton>
            <FeedbackButton onPress={() => void signOut()}><Text className="font-sans-semibold text-xs text-mist">Sign out</Text></FeedbackButton>
          </View>
        </View>
      ) : null}
      <BlurTargetView ref={blurTarget} style={{ flex: 1 }}>
        {activeTab === 'home' && <HomeScreen key={homeCategory ?? 'home'} initialCategory={homeCategory} onNavigateTab={navigate} />}
        {activeTab === 'library' && <CategoriesScreen onOpen={(name) => { setHomeCategory(name); setActiveTab('home'); }}
          onManagePlaylists={() => navigate('playlists')} onSignIn={() => navigate('profile')} />}
        {activeTab === 'playlists' && (
          <View className="flex-1 bg-obsidian">
            <FeedbackButton onPress={() => navigate('library')} className="flex-row items-center self-start px-5 py-3">
              <ArrowLeft size={18} color="#C2B5FF" />
              <Text className="ml-2 font-sans-semibold text-sm text-crimson-bright">Categories</Text>
            </FeedbackButton>
            <LibraryScreen onBack={() => navigate('library')} />
          </View>
        )}
        {activeTab === 'converter' && <ConverterScreen />}
        {activeTab === 'profile' && <ProfileScreen onOpenTrash={() => navigate('trash')} />}
        {activeTab === 'trash' && <TrashScreen onBack={() => navigate('profile')} />}
      </BlurTargetView>

      {/* Docked Mini Player & Floating Dark Tab Bar */}
      <View className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-obsidian via-obsidian/95 to-transparent pb-2">
        <MiniPlayer />

        <View className="mx-3 flex-row items-center justify-around overflow-hidden rounded-3xl border border-white/15 bg-void/75 py-2">
          <BlurView pointerEvents="none" blurTarget={blurTarget} blurMethod="dimezisBlurView" intensity={55} tint="dark" style={StyleSheet.absoluteFill} />
          {(
            [
              { key: 'home', label: 'Sanctuary', icon: Home },
              { key: 'library', label: 'Categories', icon: LayoutGrid },
              { key: 'converter', label: 'Convert', icon: Wand2 },
              { key: 'profile', label: 'Profile', icon: User },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key || (activeTab === 'playlists' && tab.key === 'library') || (activeTab === 'trash' && tab.key === 'profile');
            return (
              <FeedbackButton
                key={tab.key}
                onPress={() => navigate(tab.key)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                className={active ? 'items-center rounded-2xl bg-white/10 px-3 py-1' : 'items-center px-3 py-1'}
              >
                <Icon size={20} color={active ? '#C2B5FF' : '#A9B3CA'} />
                <Text
                  className={`mt-1 font-sans-semibold text-[11px] ${
                    active ? 'text-crimson-bright' : 'text-mist'
                  }`}
                >
                  {tab.label}
                </Text>
              </FeedbackButton>
            );
          })}
        </View>
      </View>

      <FullPlayerModal />
    </SafeAreaView>
  );
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    Cinzel_700Bold,
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    Amiri_400Regular,
    Amiri_700Bold,
    ReemKufiArabic: require('./assets/fonts/ReemKufi-Arabic.ttf'),
    AlQalam: require('./assets/fonts/Al-Qalam.ttf'),
  });

  if (fontError) {
    return (
      <View className="flex-1 items-center justify-center bg-obsidian px-6">
        <Text className="text-center text-base text-ivory">The app could not load its fonts. Restart SIDRA to try again.</Text>
      </View>
    );
  }

  if (!fontsLoaded) {
    return (
      <View className="flex-1 items-center justify-center bg-obsidian">
        <ActivityIndicator color="#C2B5FF" size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <CategoryProvider>
          <PlayerProvider>
            <DeleteInteractionProvider>
              <SidraShell />
            </DeleteInteractionProvider>
          </PlayerProvider>
        </CategoryProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
