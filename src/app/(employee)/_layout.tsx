import { Tabs } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { tabIcon, useTabOptions } from '@/components/tabs';
import { useStore } from '@/data/store';
import { syncAutoPunch } from '@/lib/autopunch';

// Open on Today, whichever way someone arrives.
export const unstable_settings = { anchor: 'home' };

export default function EmployeeTabs() {
  const { me, office, phone } = useStore();
  const officeKey = office && `${office.latitude},${office.longitude},${office.punchRadius},${office.exitRadius},${office.name}`;
  // Whenever the office or the registered phone changes, or the app opens, make sure the phone watches the right place.
  useEffect(() => {
    const sync = () => void syncAutoPunch(me.id, office, phone).catch(() => undefined);
    sync();
    // Also on coming back, e.g. after turning location on in settings. Cheap when nothing changed.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- officeKey stands for office
  }, [me.id, officeKey, phone]);
  return (
    <Tabs backBehavior="initialRoute" screenOptions={useTabOptions()}>
      <Tabs.Screen name="home" options={{ title: 'Today', tabBarIcon: tabIcon('clock') }} />
      <Tabs.Screen name="attendance" options={{ title: 'Attendance', tabBarIcon: tabIcon('calendar') }} />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: tabIcon('user') }} />
    </Tabs>
  );
}
