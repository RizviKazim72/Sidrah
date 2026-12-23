import { LinearGradient } from 'expo-linear-gradient';
import { BookOpen, Minus, Plus } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TrackLyrics } from '../types/sidra';
import { splitLyricsVerses } from '../utils/lyricsVerses';

type Section = keyof TrackLyrics;
const sections: { key: Section; label: string }[] = [
  { key: 'arabic', label: 'Arabic' },
  { key: 'transliteration', label: 'Roman' },
  { key: 'translation', label: 'Meaning' },
  { key: 'plainText', label: 'Notes' },
];

function usesArabicScript(text: string) {
  const arabic = (text.match(/[\u0620-\u064A\u066E-\u06D3\u0750-\u077F\u08A0-\u08FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z]/g) ?? []).length;
  return arabic > 0 && arabic >= latin;
}

export const LyricsReader = React.memo(function LyricsReader({ lyrics, category, onEdit }: {
  lyrics: TrackLyrics;
  category: string;
  onEdit: () => void;
}) {
  const available = sections.filter(({ key }) => lyrics[key]?.trim());
  const [selected, setSelected] = useState<Section>('arabic');
  const [sizes, setSizes] = useState({ arabic: 30, other: 17 });
  const active = available.find(({ key }) => key === selected)?.key ?? available[0]?.key;
  const sectionText = active ? lyrics[active] : '';
  const verses = useMemo(() => splitLyricsVerses(sectionText), [sectionText]);
  const isQuran = /qur.?an|surah|sura/i.test(category);
  const unit = isQuran ? 'Ayah' : 'Passage';
  const ayahCount = verses.filter((v) => !v.isBismillah).length;

  if (!active) {
    return (
      <View style={styles.empty}>
        <BookOpen size={26} color="#C2B5FF" />
        <Text style={styles.emptyTitle}>No lyrics yet</Text>
        <Text style={styles.hint}>Add Arabic text, a transliteration or a meaning to start reading.</Text>
        <Pressable accessibilityRole="button" onPress={onEdit} style={styles.addButton}>
          <Text style={styles.addLabel}>Add lyrics</Text>
        </Pressable>
      </View>
    );
  }

  const changeSize = (delta: number) => {
    const key = active === 'arabic' ? 'arabic' : 'other';
    setSizes((previous) => ({
      ...previous,
      [key]: Math.max(key === 'arabic' ? 22 : 14, Math.min(key === 'arabic' ? 46 : 27, previous[key] + delta)),
    }));
  };
  const size = active === 'arabic' ? sizes.arabic : sizes.other;

  return (
    <View style={styles.root}>
      <View style={styles.hero}>
        <LinearGradient colors={['#30284B', '#1B2238', '#171D30']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
        <View style={styles.heroIcon}><BookOpen size={19} color="#D4C8FF" /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>READING VIEW</Text>
          <Text style={styles.heroTitle}>{isQuran ? 'Ayah reader' : 'Recitation reader'}</Text>
        </View>
      </View>

      <View style={styles.tabs}>
        {available.map(({ key, label }) => (
          <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: key === active }}
            onPress={() => setSelected(key)} style={[styles.tab, key === active && styles.tabActive]}>
            <Text style={[styles.tabLabel, key === active && styles.tabLabelActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.toolbar}>
        <Text style={styles.count}>{ayahCount} {unit.toLowerCase()}{ayahCount === 1 ? '' : 's'}</Text>
        <View style={styles.sizeControl}>
          <Pressable accessibilityRole="button" accessibilityLabel="Decrease text size" onPress={() => changeSize(-2)} style={styles.sizeButton}>
            <Minus size={16} color="#D5CBEF" />
          </Pressable>
          <Text style={styles.sizeLabel}>Aa</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Increase text size" onPress={() => changeSize(2)} style={styles.sizeButton}>
            <Plus size={16} color="#D5CBEF" />
          </Pressable>
        </View>
      </View>

      {verses.map((verse, index) => {
        const rtl = usesArabicScript(verse.text);
        if (verse.isBismillah) {
          return (
            <View key={index} style={[styles.card, styles.bismillahCard]}>
              <Text selectable style={[
                styles.body,
                { fontSize: size, lineHeight: Math.round(size * (rtl ? 1.9 : 1.65)) },
                rtl ? styles.rtl : styles.bismillahLtr,
                styles.bismillahText,
              ]}>{verse.text}</Text>
            </View>
          );
        }
        return (
          <View key={index} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.numberBadge}><Text style={styles.number}>{verse.number}</Text></View>
              <Text style={styles.unit}>{unit.toUpperCase()} {verse.number}</Text>
              <View style={styles.rule} />
            </View>
            <Text selectable style={[
              styles.body,
              { fontSize: size, lineHeight: Math.round(size * (rtl ? 1.9 : 1.65)) },
              rtl && styles.rtl,
            ]}>{verse.text}</Text>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: 12, paddingBottom: 28 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: '#514565' },
  heroIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: '#473B64', alignItems: 'center', justifyContent: 'center' },
  eyebrow: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 2, color: '#C4B5F0' },
  heroTitle: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 19, color: '#F5F0FF', marginTop: 2 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, backgroundColor: '#111729', borderRadius: 16, padding: 4, borderWidth: 1, borderColor: '#303449' },
  tab: { flexGrow: 1, paddingHorizontal: 10, paddingVertical: 10, borderRadius: 12, alignItems: 'center' },
  tabActive: { backgroundColor: '#42365E' },
  tabLabel: { fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, color: '#A8A5BC' },
  tabLabelActive: { color: '#F5EEFF' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  count: { color: '#B8B2CB', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 13 },
  sizeControl: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, borderWidth: 1, borderColor: '#38384F', backgroundColor: '#1B2033' },
  sizeButton: { padding: 9 },
  sizeLabel: { fontFamily: 'PlusJakartaSans_700Bold', color: '#E3D9FF', fontSize: 13 },
  card: { borderRadius: 22, padding: 18, backgroundColor: '#1B2134', borderWidth: 1, borderColor: '#38374F' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 10 },
  numberBadge: { minWidth: 29, height: 29, paddingHorizontal: 7, borderRadius: 10, backgroundColor: '#392F52', alignItems: 'center', justifyContent: 'center' },
  number: { color: '#DCCBFF', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 12 },
  unit: { color: '#BCADD9', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 1.3 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#454058' },
  body: { color: '#F1EDFA', fontFamily: 'PlusJakartaSans_400Regular' },
  rtl: { fontFamily: 'AlQalam', writingDirection: 'rtl', textAlign: 'right', includeFontPadding: true },
  bismillahCard: { backgroundColor: '#161C2E', borderColor: '#483D68', alignItems: 'center', paddingVertical: 14 },
  bismillahText: { textAlign: 'center', color: '#E8DFFF' },
  bismillahLtr: { textAlign: 'center' },
  empty: { padding: 24, alignItems: 'center', gap: 12, borderRadius: 22, backgroundColor: '#1B2134', borderWidth: 1, borderColor: '#38374F' },
  emptyTitle: { color: '#F5F0FF', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 19 },
  hint: { color: '#B8B2CB', textAlign: 'center', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, lineHeight: 21 },
  addButton: { backgroundColor: '#42365E', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 16 },
  addLabel: { color: '#F5EEFF', fontFamily: 'PlusJakartaSans_600SemiBold' },
});
