import React from 'react';
import { TouchableOpacity } from 'react-native';

// Shared touch feedback keeps controls consistent across screens.
export function FeedbackButton(props: React.ComponentProps<typeof TouchableOpacity>) {
  return (
    <TouchableOpacity
      {...props}
      activeOpacity={props.activeOpacity ?? 0.72}
      hitSlop={props.hitSlop ?? 4}
      accessibilityRole={props.accessibilityRole ?? 'button'}
      accessibilityState={{ ...props.accessibilityState, disabled: Boolean(props.disabled) }}
    />
  );
}
