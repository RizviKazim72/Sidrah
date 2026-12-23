import React from 'react';
import { Text } from 'react-native';

export function ArabicLogo({ compact = false }: { compact?: boolean }) {
  return (
    <Text accessibilityLabel="Sidra" style={{
      fontFamily: 'ReemKufiArabic',
      fontSize: compact ? 26 : 32,
      color: '#FFFFFF',
      textShadowColor: 'rgba(210,200,255,0.8)',
      textShadowOffset: { width: 0, height: 0 },
      textShadowRadius: 9,
      lineHeight: compact ? 36 : 44,
    }}>
      سِدْرَة
    </Text>
  );
}
