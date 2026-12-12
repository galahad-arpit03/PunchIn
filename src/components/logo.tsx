import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { color, tone } from '@/lib/theme';
import { T } from './ui';

/** The app mark: a P whose bowl is a clock. Keep in step with assets/logo.svg. */
export function LogoMark({ size = 48 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Rect width={1024} height={1024} rx={232} fill={color.brand} />
      <Path d="M328 414V794" stroke="#FFFFFF" strokeWidth={100} strokeLinecap="round" />
      <Circle cx={512} cy={414} r={184} fill="none" stroke="#FFFFFF" strokeWidth={100} />
      <Path d="M512 334V418L570 454" fill="none" stroke={tone.working.fill} strokeWidth={54} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Logo() {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }} accessible accessibilityLabel="PunchIn">
      <LogoMark size={44} />
      <T variant="title" style={{ fontSize: 24 }}>PunchIn</T>
    </View>
  );
}
