import { FeedbackButton } from '../components/FeedbackButton';
/**
 * @file ProfileScreen.tsx
 * @description User Profile, Account Creation (Phone, Google, Email), Avatar Upload,
 * Skip Interval Preference (5s / 10s / 15s), and Backend Server URL Configuration.
 */

import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, LogOut, Mail, Phone, Server, ShieldCheck, User, Trash2, ChevronRight, Eye, EyeOff } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Alert, Image, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { usePlayer } from '../context/PlayerContext';
import { getApiBaseUrl, resolveMediaUrl, setApiBaseUrl, sidraApi } from '../services/api';
import { SkipInterval } from '../types/sidra';

export function ProfileScreen({ onOpenTrash }: { onOpenTrash: () => void }) {
  const { user, signInWithPhone, signInWithGoogle, signInWithEmail, registerWithEmail, updateProfile, refreshUser, signOut } =
    useAuth();
  const { setSkipSeconds } = usePlayer();

  const demoAuthEnabled = __DEV__ && process.env.EXPO_PUBLIC_ENABLE_DEMO_AUTH === 'true';
  const [authTab, setAuthTab] = useState<'phone' | 'google' | 'email'>('email');
  const [phone, setPhone] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const [serverUrl, setServerUrl] = useState(getApiBaseUrl());

  const handleSaveServerUrl = async () => {
    try {
      const previous = getApiBaseUrl();
      await setApiBaseUrl(serverUrl);
      if (previous !== getApiBaseUrl()) await signOut();
      setServerUrl(getApiBaseUrl());
      Alert.alert('Saved', 'Server address updated. Sign in again if the server changed.');
    } catch (err) {
      Alert.alert('Could not save server', err instanceof Error ? err.message : 'Please try again.');
    }
  };

  const handleSkipChange = async (seconds: SkipInterval) => {
    if (!user || busy) return;
    const previous = user.preferredSkipSeconds;
    setBusy(true);
    setSkipSeconds(seconds);
    try { await updateProfile({ preferredSkipSeconds: seconds }); }
    catch (err) {
      setSkipSeconds(previous);
      Alert.alert('Could not save preference', err instanceof Error ? err.message : 'Please try again.');
    } finally { setBusy(false); }
  };

  const handlePhoneAuth = async () => {
    try {
      setBusy(true);
      await signInWithPhone(phone, displayName);
    } catch (err) {
      Alert.alert('Auth Error', err instanceof Error ? err.message : 'Phone sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (!email.trim()) {
      Alert.alert('Google Email', 'Enter your Google email address to link your SIDRA profile.');
      return;
    }
    try {
      setBusy(true);
      await signInWithGoogle({
        googleId: `google_${email.trim().toLowerCase()}`,
        email: email.trim(),
        displayName: displayName.trim() || undefined,
      });
    } catch (err) {
      Alert.alert('Auth Error', err instanceof Error ? err.message : 'Google sign-in failed');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async () => {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || !password || (isRegister && password.length < 8)) {
      setAuthError(isRegister ? 'Enter a valid email and at least 8 password characters.' : 'Enter your email and password.');
      return;
    }
    try {
      setAuthError('');
      setBusy(true);
      if (isRegister) {
        await registerWithEmail(email, password, displayName);
      } else {
        await signInWithEmail(email, password);
      }
      setPassword('');
      setShowPassword(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  const handleUploadAvatar = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (res.canceled || !res.assets[0]) return;
    const asset = res.assets[0];
    try {
      setBusy(true);
      await sidraApi.uploadAvatar({
        uri: asset.uri,
        name: asset.fileName || `avatar_${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
      });
      await refreshUser();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Avatar upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView
      className="flex-1 bg-obsidian px-4 pt-4"
      contentContainerStyle={{ paddingBottom: 140 }}
      keyboardShouldPersistTaps="handled"
    >
      <Text className="mb-4 font-display text-xl tracking-wider text-ivory">PROFILE & ACCOUNT</Text>

      {user ? (
        /* Signed-in Profile View */
        <View className="gap-4">
          <LinearGradient
            colors={['#34305A', '#172B38']}
            className="items-center rounded-3xl border border-crimson/40 p-6"
          >
            <FeedbackButton onPress={handleUploadAvatar}>
              {user.avatarUrl ? (
                <Image
                  source={{ uri: resolveMediaUrl(user.avatarUrl) }}
                  className="h-24 w-24 rounded-full border-2 border-crimson-bright"
                />
              ) : (
                <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-crimson-bright bg-card">
                  <User size={40} color="#C2B5FF" />
                </View>
              )}
            </FeedbackButton>
            <Text className="mt-3 font-sans-bold text-xl text-ivory">{user.displayName}</Text>
            <Text className="mt-0.5 font-sans text-xs text-mist">
              {user.phone || user.email} • Signed in via {user.authProvider}
            </Text>
            <Text className="mt-2 font-sans text-[11px] text-crimson-bright">
              Tap avatar to change photo
            </Text>
          </LinearGradient>

          {/* Default Skip Interval */}
          <View className="rounded-2xl border border-white/10 bg-card p-4">
            <Text className="mb-2 font-sans-bold text-sm text-ivory">
              Default Forward / Backward Skip
            </Text>
            <View className="flex-row gap-2.5">
              {([5, 10, 15] as SkipInterval[]).map((sec) => {
                const active = user.preferredSkipSeconds === sec;
                return (
                  <FeedbackButton
                    key={sec}
                    onPress={() => void handleSkipChange(sec)}
                    disabled={busy}
                    accessibilityState={{ selected: active }}
                    className={`flex-1 items-center rounded-xl py-2.5 border ${
                      active ? 'bg-crimson border-crimson-bright' : 'bg-void border-white/10'
                    }`}
                  >
                    <Text className="font-sans-bold text-xs text-ivory">{sec} Seconds</Text>
                  </FeedbackButton>
                );
              })}
            </View>
          </View>

          <FeedbackButton onPress={onOpenTrash}
            className="flex-row items-center rounded-2xl border border-white/10 bg-card p-4">
            <Trash2 size={20} color="#C2B5FF" />
            <Text className="ml-3 flex-1 font-sans-bold text-sm text-ivory">Trash bin</Text>
            <ChevronRight size={18} color="#A9B3CA" />
          </FeedbackButton>
          <FeedbackButton
            onPress={signOut}
            className="flex-row items-center justify-center rounded-2xl border border-crimson/40 bg-crimson/15 py-3.5"
          >
            <LogOut size={16} color="#C2B5FF" />
            <Text className="ml-2 font-sans-bold text-sm text-crimson-bright">Sign Out</Text>
          </FeedbackButton>
        </View>
      ) : (
        /* Sign In / Create Account Card */
        <View className="rounded-3xl border border-crimson/35 bg-card p-5">
          <View className="mb-4 flex-row items-center">
            <ShieldCheck size={20} color="#C2B5FF" />
            <Text className="ml-2 font-sans-bold text-base text-ivory">
              Create or Sign In to SIDRA
            </Text>
          </View>

          {/* Auth Provider Tabs */}
          {demoAuthEnabled ? <View className="mb-4 flex-row rounded-xl bg-void p-1">
            {(
              [
                ...(demoAuthEnabled ? [
                  { id: 'phone', label: 'Phone', icon: Phone },
                  { id: 'google', label: 'Google', icon: User },
                ] as const : []),
                { id: 'email', label: 'Email', icon: Mail },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = authTab === tab.id;
              return (
                <FeedbackButton
                  key={tab.id}
                  onPress={() => setAuthTab(tab.id)}
                  className={`flex-1 flex-row items-center justify-center rounded-lg py-2 ${
                    active ? 'bg-crimson' : ''
                  }`}
                >
                  <Icon size={13} color={active ? '#FFF' : '#A9B3CA'} />
                  <Text
                    className={`ml-1.5 font-sans-semibold text-xs ${
                      active ? 'text-white' : 'text-mist'
                    }`}
                  >
                    {tab.label}
                  </Text>
                </FeedbackButton>
              );
            })}
          </View> : null}

          {demoAuthEnabled || isRegister ? <TextInput
            value={displayName}
            onChangeText={setDisplayName}
            accessibilityLabel="Display name"
            placeholder="Your Name (Optional)"
            placeholderTextColor="#69748D"
            className="mb-3 rounded-xl border border-white/15 bg-void px-3.5 py-3 font-sans text-sm text-ivory"
          /> : null}

          {authTab === 'phone' ? (
            <>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                placeholder="+91 98765 43210"
                placeholderTextColor="#69748D"
                className="mb-4 rounded-xl border border-white/15 bg-void px-3.5 py-3 font-sans text-sm text-ivory"
              />
              <FeedbackButton
                onPress={handlePhoneAuth}
                disabled={busy}
                className="items-center rounded-xl bg-crimson py-3.5"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text className="font-sans-bold text-sm text-white">Continue with Phone</Text>
                )}
              </FeedbackButton>
            </>
          ) : authTab === 'google' ? (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                accessibilityLabel="Email address"
                placeholder="your.name@gmail.com"
                placeholderTextColor="#69748D"
                className="mb-4 rounded-xl border border-white/15 bg-void px-3.5 py-3 font-sans text-sm text-ivory"
              />
              <FeedbackButton
                onPress={handleGoogleAuth}
                disabled={busy}
                className="items-center rounded-xl bg-crimson py-3.5"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text className="font-sans-bold text-sm text-white">
                    Continue with Google Account
                  </Text>
                )}
              </FeedbackButton>
            </>
          ) : (
            <>
              <TextInput
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                accessibilityLabel="Email address"
                placeholder="Email address"
                placeholderTextColor="#69748D"
                className="mb-3 rounded-xl border border-white/15 bg-void px-3.5 py-3 font-sans text-sm text-ivory"
              />
              <View className="mb-4 flex-row items-center rounded-xl border border-white/15 bg-void pr-3">
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  accessibilityLabel="Password"
                  onSubmitEditing={() => void handleEmailAuth()}
                  placeholder={isRegister ? 'Password (min 8 chars)' : 'Password'}
                  placeholderTextColor="#69748D"
                  className="flex-1 px-3.5 py-3 font-sans text-sm text-ivory"
                />
                <FeedbackButton onPress={() => setShowPassword((value) => !value)}
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? <EyeOff size={18} color="#A9B3CA" /> : <Eye size={18} color="#A9B3CA" />}
                </FeedbackButton>
              </View>
              {authError ? <Text accessibilityRole="alert" className="mb-3 font-sans text-xs text-rose-300">{authError}</Text> : null}
              <FeedbackButton
                onPress={handleEmailAuth}
                disabled={busy}
                className="items-center rounded-xl bg-crimson py-3.5"
              >
                {busy ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text className="font-sans-bold text-sm text-white">
                    {isRegister ? 'Create Account' : 'Sign In'}
                  </Text>
                )}
              </FeedbackButton>
              <FeedbackButton onPress={() => { setIsRegister((v) => !v); setAuthError(''); }} className="mt-3 items-center">
                <Text className="font-sans text-xs text-crimson-bright">
                  {isRegister ? 'Already have an account? Sign In' : 'New here? Create Account'}
                </Text>
              </FeedbackButton>
            </>
          )}
        </View>
      )}

      {/* Backend Server URL Configuration */}
      <View className="mt-5 rounded-2xl border border-white/10 bg-card p-4">
        <View className="mb-2 flex-row items-center">
          <Server size={15} color="#C2B5FF" />
          <Text className="ml-2 font-sans-bold text-xs uppercase tracking-wider text-mist">
            Backend Server URL
          </Text>
        </View>
        <Text className="mb-2 font-sans text-[11px] text-ash">
          Android Emulator: http://10.0.2.2:5000 • Physical Phone: http://YOUR_PC_IP:5000
        </Text>
        <View className="flex-row gap-2">
          <TextInput
            value={serverUrl}
            onChangeText={setServerUrl}
            autoCapitalize="none"
            className="flex-1 rounded-xl border border-white/15 bg-void px-3 py-2.5 font-sans text-xs text-ivory"
          />
          <FeedbackButton
            onPress={handleSaveServerUrl}
            className="items-center justify-center rounded-xl bg-crimson px-4"
          >
            <Check size={16} color="#FFF" />
          </FeedbackButton>
        </View>
      </View>
    </ScrollView>
  );
}
