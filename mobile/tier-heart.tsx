import React from 'react';
import { Path, Svg } from 'react-native-svg';
import { theme } from './ui';

export function TierHeart({ size, filled = false }: { size: number; filled?: boolean }) {
  const color = filled ? theme.loss : theme.muted;
  return <Svg width={size} height={size} viewBox="0 0 24 24" accessible={false}>
    <Path d="M12 20.5 3.8 12.6C-1 7.9 5.8 1.4 10.4 6L12 7.6 13.6 6C18.2 1.4 25 7.9 20.2 12.6Z"
      fill={filled ? color : 'none'} stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
  </Svg>;
}
