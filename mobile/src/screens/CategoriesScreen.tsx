import { FeedbackButton } from '../components/FeedbackButton';
import { LinearGradient } from 'expo-linear-gradient';
import { Plus, X, Check, FolderHeart, ListMusic, ChevronRight } from 'lucide-react-native';
import React, { useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, Text, TextInput, View } from 'react-native';
import { CardArtwork } from '../components/PrismArtwork';
import { CategoryGlyph, categoryColors, gradients, newCategoryColors } from '../components/CategoryVisuals';
import { useCategories } from '../context/CategoryContext';
import { useAuth } from '../context/AuthContext';
import { Holdable, useDeleteInteractions } from '../context/DeleteInteractionContext';
import { sidraApi } from '../services/api';
import { Category, CATEGORY_GRADIENTS, CATEGORY_ICONS } from '../types/sidra';

export function CategoriesScreen({ onOpen, onManagePlaylists, onSignIn }: {
  onOpen: (name: string) => void; onManagePlaylists: () => void; onSignIn: () => void;
}) {
  const { user } = useAuth();
  const { confirmTyped, armedName } = useDeleteInteractions();
  const { categories, loading, error, refresh } = useCategories();
  const [editor, setEditor] = useState<Category | 'new' | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState<Category['icon']>('music');
  const [gradient, setGradient] = useState<Category['gradient']>('iris');
  const [custom, setCustom] = useState(false);
  const [startColor, setStartColor] = useState('#7855A6');
  const [endColor, setEndColor] = useState('#172A43');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const openEditor = (category: Category | 'new') => {
    setName(category === 'new' ? '' : category.name);
    setIcon(category === 'new' ? 'music' : category.icon);
    setGradient(category === 'new' ? 'iris' : category.gradient);
    const colors = category === 'new' ? newCategoryColors() : category.customColors;
    setCustom(category === 'new' || colors?.length === 2);
    setStartColor(colors?.[0] || gradients[category === 'new' ? 'iris' : category.gradient][0]);
    setEndColor(colors?.[1] || gradients[category === 'new' ? 'iris' : category.gradient][2]);
    setFormError('');
    setEditor(category);
  };
  const save = async () => {
    if (!name.trim() || !editor) { setFormError('Enter a category name.'); return; }
    if (custom && ![startColor, endColor].every((c) => /^#[0-9a-f]{6}$/i.test(c))) {
      setFormError('Enter two colors in #RRGGBB format.'); return;
    }
    setBusy(true);
    try {
      const payload = { name: name.trim(), icon, gradient, customColors: custom ? [startColor, endColor] : [] };
      if (editor === 'new') await sidraApi.createCategory(payload);
      else await sidraApi.updateCategory(editor._id, payload);
      await refresh();
      setEditor(null);
    } catch (err) { setFormError(err instanceof Error ? err.message : 'Could not save category.'); }
    finally { setBusy(false); }
  };
  const remove = (category: Category) => {
    confirmTyped({
      kind: 'category', name: category.name,
      action: async () => { await sidraApi.deleteCategory(category._id); await refresh(); },
    });
  };
  return (
    <View className="flex-1 bg-obsidian">
      <ScrollView scrollEnabled={!armedName} showsVerticalScrollIndicator={false} contentContainerStyle={{ padding: 20, paddingBottom: 150 }}>
        <View className="mb-5 flex-row items-center justify-between">
          <View>
            <Text className="font-sans-semibold text-[10px] tracking-[2px] text-crimson-bright">YOUR LIBRARY</Text>
            <Text className="mt-1 font-sans-bold text-3xl text-ivory">Categories</Text>
          </View>
          <FeedbackButton onPress={() => user ? openEditor('new') : onSignIn()} accessibilityRole="button"
            className="flex-row items-center rounded-full bg-crimson px-4 py-2.5">
            <Plus size={17} color="#FFFFFF" />
            <Text className="ml-1.5 font-sans-bold text-sm text-white">New</Text>
          </FeedbackButton>
        </View>
        <Text className="mb-5 font-sans text-sm text-mist">Hold a category to edit it or drag it to the delete target.</Text>
        {!user ? (
          <FeedbackButton onPress={onSignIn} className="mb-4 rounded-2xl border border-white/10 bg-card p-4">
            <Text className="font-sans-semibold text-sm text-crimson-bright">Sign in to manage your categories</Text>
          </FeedbackButton>
        ) : null}
        {error ? (
          <FeedbackButton onPress={() => void refresh()} className="mb-4 rounded-2xl bg-card p-4">
            <Text className="font-sans text-sm text-mist">{error} Tap to retry.</Text>
          </FeedbackButton>
        ) : null}
        {loading && !categories.length ? <ActivityIndicator color="#C2B5FF" /> : null}
        <View className="flex-row flex-wrap justify-between">
          {categories.map((category) => {
            return (
              <Holdable key={category._id} itemName={category.name}
                onDelete={category._id === 'uncategorized' ? undefined : () => remove(category)}
                onEdit={category._id === 'uncategorized' ? undefined : () => openEditor(category)}
                onPress={() => onOpen(category.name)} dragCard
                containerStyle={{ width: '48%', marginBottom: 12 }}
                style={{ minHeight: 146, borderRadius: 22, overflow: 'hidden' }}>
                <LinearGradient colors={categoryColors(category)} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                  style={{ minHeight: 146, borderRadius: 22, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)', overflow: 'hidden', justifyContent: 'space-between', padding: 14 }}>
                    <View pointerEvents="none" style={{ position: 'absolute', right: -17, top: 20, opacity: 0.3 }}>
                      <CardArtwork color="#F2E7FF" />
                    </View>
                    <View className="h-10 w-10 items-center justify-center rounded-2xl border border-white/20 bg-white/10">
                      <CategoryGlyph icon={category.icon} size={21} color="#F4F1FF" />
                    </View>
                    <View>
                      <Text numberOfLines={2} className="font-sans-bold text-lg text-white">{category.name}</Text>
                      <Text className="mt-0.5 font-sans text-xs text-white/75">{category.trackCount} tracks</Text>
                    </View>
                </LinearGradient>
              </Holdable>
            );
          })}
        </View>
        {user && !loading && !error && !categories.length ? (
          <View className="items-center rounded-3xl border border-white/10 bg-card p-7">
            <FolderHeart size={28} color="#C2B5FF" />
            <Text className="mt-3 font-sans-bold text-base text-ivory">Create your first category</Text>
          </View>
        ) : null}
        <FeedbackButton onPress={onManagePlaylists}
          className="mt-4 flex-row items-center rounded-2xl border border-white/10 bg-card p-4">
          <ListMusic size={20} color="#C2B5FF" />
          <Text className="ml-3 flex-1 font-sans-semibold text-sm text-ivory">Manage playlists and folders</Text>
          <ChevronRight size={17} color="#A9B3CA" />
        </FeedbackButton>
      </ScrollView>
      <Modal visible={editor !== null} transparent animationType="slide" onRequestClose={() => { if (!busy) setEditor(null); }}>
        <View className="flex-1 justify-end bg-black/65">
          <View className="max-h-[90%] rounded-t-[28px] border border-white/15 bg-void px-5 pb-6 pt-5">
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="font-sans-bold text-xl text-ivory">{editor === 'new' ? 'New category' : 'Edit category'}</Text>
              <FeedbackButton onPress={() => setEditor(null)} disabled={busy} accessibilityLabel="Close"
                className="rounded-full bg-card p-2"><X size={19} color="#A9B3CA" /></FeedbackButton>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <LinearGradient colors={categoryColors({ gradient, customColors: custom ? [startColor, endColor] : [] })} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                className="mb-4 flex-row items-center rounded-2xl p-4">
                <CategoryGlyph icon={icon} size={24} color="#FFFFFF" />
                <Text numberOfLines={1} className="ml-3 flex-1 font-sans-bold text-lg text-white">{name.trim() || 'Category preview'}</Text>
              </LinearGradient>
              <Text className="mb-2 font-sans-semibold text-xs text-mist">Category name</Text>
              <TextInput value={name} onChangeText={setName} maxLength={48} placeholder="Enter a name"
                placeholderTextColor="#8290AA" className="mb-4 rounded-xl border border-white/10 bg-card px-4 py-3 font-sans text-sm text-ivory" />
              <Text className="mb-2 font-sans-semibold text-xs text-mist">Icon</Text>
              <View className="mb-4 flex-row flex-wrap gap-2">
                {CATEGORY_ICONS.map((item) => {
                  return (
                    <FeedbackButton key={item} onPress={() => setIcon(item)} accessibilityLabel={item}
                      accessibilityState={{ selected: icon === item }}
                      className={'h-10 w-10 items-center justify-center rounded-xl border ' + (icon === item ? 'border-crimson-bright bg-crimson/25' : 'border-white/10 bg-card')}>
                      <CategoryGlyph icon={item} size={19} color={icon === item ? '#C2B5FF' : '#A9B3CA'} />
                    </FeedbackButton>
                  );
                })}
              </View>
              <Text className="mb-2 font-sans-semibold text-xs text-mist">Background gradient</Text>
              <View className="mb-4 flex-row flex-wrap gap-2">
                {CATEGORY_GRADIENTS.map((item) => (
                  <FeedbackButton key={item} onPress={() => { setGradient(item); setCustom(false); }} accessibilityLabel={item}
                    accessibilityState={{ selected: !custom && gradient === item }}
                    style={{ borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: !custom && gradient === item ? '#F4F1FF' : 'transparent' }}>
                    <LinearGradient colors={gradients[item]} style={{ width: 46, height: 34, alignItems: 'center', justifyContent: 'center' }}>
                      {!custom && gradient === item ? <Check size={16} color="#FFFFFF" /> : null}
                    </LinearGradient>
                  </FeedbackButton>
                ))}
              </View>
              <FeedbackButton onPress={() => setCustom(!custom)}
                className="mb-3 self-start rounded-full border border-white/15 bg-card px-3 py-2">
                <Text className="font-sans-semibold text-xs text-crimson-bright">{custom ? 'Use preset colors' : 'Custom gradient colors'}</Text>
              </FeedbackButton>
              {custom ? (
                <View className="mb-4 flex-row gap-2">
                  <TextInput value={startColor} onChangeText={setStartColor} autoCapitalize="characters" maxLength={7}
                    placeholder="Start #RRGGBB" placeholderTextColor="#8290AA"
                    className="flex-1 rounded-xl border border-white/10 bg-card px-3 py-3 font-sans text-sm text-ivory" />
                  <TextInput value={endColor} onChangeText={setEndColor} autoCapitalize="characters" maxLength={7}
                    placeholder="End #RRGGBB" placeholderTextColor="#8290AA"
                    className="flex-1 rounded-xl border border-white/10 bg-card px-3 py-3 font-sans text-sm text-ivory" />
                </View>
              ) : null}
              {formError ? <Text className="mb-3 font-sans text-xs text-rose-300">{formError}</Text> : null}
              <View className="mb-3 flex-row gap-3">
                <FeedbackButton onPress={() => void save()} disabled={busy}
                  className="flex-1 items-center justify-center rounded-2xl bg-crimson py-3.5">
                  {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text className="font-sans-bold text-sm text-white">Save category</Text>}
                </FeedbackButton>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}
