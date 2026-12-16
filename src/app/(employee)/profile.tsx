import { router } from 'expo-router';
import { View } from 'react-native';

import { Avatar, Group, Row, Screen, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { isOn, autoPunchAvailable, useReadiness } from '@/lib/autopunch';
import { space } from '@/lib/theme';

export default function Profile() {
  const { me, company, office, phones, corrections, wfhDays, reload, logOut } = useStore();
  const [ready] = useReadiness();
  const auto = !autoPunchAvailable ? 'Not in Expo Go' : isOn(ready) ? 'On' : 'Set up';
  const pending = [...corrections, ...wfhDays].filter((r) => r.employeeId === me.id && r.status === 'pending').length;
  const registered = phones.find((p) => p.memberId === me.id && p.status === 'active');
  return (
    <Screen top onRefresh={reload}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Avatar name={me.name} size={64} />
        <View style={{ flex: 1 }}>
          <T variant="title" accessibilityRole="header">{me.name}</T>
          <T soft>{me.title || me.email}</T>
        </View>
      </View>
      <Group>
        <Row first title="Company" value={company.name} />
        <Row title="Office" value={office?.name ?? 'Not set yet'} />
        <Row title="Registered phone" value={registered?.label ?? 'Not set up yet'} />
      </Group>
      <Group>
        <Row first title="Automatic punching" value={auto} onPress={() => router.push('/auto-punch')} />
        <Row title="My requests" value={pending ? `${pending} pending` : undefined} onPress={() => router.push('/my-requests')} />
        <Row title="Change password" onPress={() => router.push('/change-password')} />
      </Group>
      <Group>
        <Row first danger title="Log out" onPress={logOut} />
      </Group>
    </Screen>
  );
}
