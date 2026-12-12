import type { ComponentProps } from 'react';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { color, font } from '@/lib/theme';
import { Icon, type IconName } from './ui';

/** Room for the icon and label, plus the phone's own navigation bar. */
export function useTabOptions(): ComponentProps<typeof Tabs>['screenOptions'] {
  const { bottom } = useSafeAreaInsets();
  return {
    headerShown: false,
    sceneStyle: { backgroundColor: color.page },
    tabBarActiveTintColor: color.brand,
    tabBarInactiveTintColor: color.inkSoft,
    tabBarStyle: { backgroundColor: color.surface, borderTopColor: color.line, elevation: 0, height: 64 + bottom, paddingTop: 6, paddingBottom: 6 + bottom },
    tabBarLabelStyle: { fontFamily: font.medium, fontSize: 12, lineHeight: 16 },
  };
}

export const tabIcon = (name: IconName) =>
  function TabIcon({ focused }: { focused: boolean }) {
    return <Icon name={name} size={22} tint={focused ? color.brand : color.inkSoft} />;
  };
