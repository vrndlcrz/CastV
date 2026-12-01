import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { THEME } from '../theme';

export const CastVLogo: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
    <Svg width={size} height={size} viewBox="0 0 32 32" fill="none">
      <Rect width={32} height={32} rx={8} fill={THEME.colors.surface} stroke={THEME.colors.border} strokeWidth={1.5} />
      <Path
        d="M7 10.5C7 9.67157 7.67157 9 8.5 9H23.5C24.3284 9 25 9.67157 25 10.5V21.5C25 22.3284 24.3284 23 23.5 23H8.5C7.67157 23 7 22.3284 7 21.5V10.5Z"
        stroke="#FFFFFF"
        strokeWidth={1.75}
      />
      <Path d="M12.5 13L16 20L19.5 13" stroke={THEME.colors.primary} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
    <Text style={{ fontSize: Math.round(size * 0.72), fontWeight: '700', letterSpacing: -0.4 }}>
      <Text style={{ color: THEME.colors.text }}>Cast</Text>
      <Text style={{ color: THEME.colors.primary }}>V</Text>
    </Text>
  </View>
);
