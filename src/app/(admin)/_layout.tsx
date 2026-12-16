import { Tabs } from 'expo-router';

import { tabIcon, useTabOptions } from '@/components/tabs';
import { useStore } from '@/data/store';
import { color, font } from '@/lib/theme';

// Open on Today, whichever way someone arrives.
export const unstable_settings = { anchor: 'overview' };

export default function AdminTabs() {
  const { waiting } = useStore();
  return (
    <Tabs backBehavior="initialRoute" screenOptions={useTabOptions()}>
      <Tabs.Screen name="overview" options={{ title: 'Today', tabBarIcon: tabIcon('home') }} />
      <Tabs.Screen name="people" options={{ title: 'People', tabBarIcon: tabIcon('users') }} />
      <Tabs.Screen
        name="requests"
        options={{
          title: 'Requests',
          tabBarIcon: tabIcon('inbox'),
          tabBarBadge: waiting.count || undefined,
          tabBarBadgeStyle: { backgroundColor: color.brand, color: '#FFFFFF', fontFamily: font.semibold, fontSize: 11 },
        }}
      />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: tabIcon('settings') }} />
    </Tabs>
  );
}
