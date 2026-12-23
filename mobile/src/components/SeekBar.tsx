import React, { useRef, useState } from 'react';
import { View } from 'react-native';

export function SeekBar({ position, duration, onSeek }: {
  position: number;
  duration: number;
  onSeek: (position: number) => Promise<void>;
}) {
  const width = useRef(1);
  const latest = useRef(0);
  const [preview, setPreview] = useState<number | null>(null);
  const value = Math.max(0, Math.min(duration, preview ?? position));
  const update = (x: number) => {
    const next = Math.max(0, Math.min(1, x / width.current)) * duration;
    latest.current = next;
    setPreview(next);
  };
  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Playback position"
      accessibilityValue={{ min: 0, max: 100, now: duration ? Math.round(value / duration * 100) : 0 }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => {
        const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;
        void onSeek(Math.max(0, Math.min(duration, position + direction * duration * 0.05)));
      }}
      onLayout={(event) => { width.current = event.nativeEvent.layout.width || 1; }}
      onStartShouldSetResponder={() => duration > 0}
      onResponderGrant={(event) => update(event.nativeEvent.locationX)}
      onResponderMove={(event) => update(event.nativeEvent.locationX)}
      onResponderRelease={() => { void onSeek(latest.current).finally(() => setPreview(null)); }}
      onResponderTerminate={() => setPreview(null)}
      className="justify-center py-4"
    >
      <View pointerEvents="none" className="h-1.5 w-full rounded-full bg-white/15">
        <View className="h-full rounded-full bg-crimson-bright" style={{ width: `${duration ? value / duration * 100 : 0}%` }} />
      </View>
    </View>
  );
}
