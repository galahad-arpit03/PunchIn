import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { MonthCalendar, MonthSwitcher } from '@/components/attendance';
import { Avatar, Empty, Group, Row, Screen, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { monthOf } from '@/lib/dates';
import { color, space } from '@/lib/theme';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { employees, phones, setPinAllowed, now } = useStore();
  const [month, setMonth] = useState(() => monthOf(now));
  const person = employees.find((e) => e.id === id);
  if (!person) return <Screen><Empty icon="user-x" title="Person not found" detail="They may have been removed from the company." /></Screen>;
  const phone = phones.find((p) => p.memberId === id && p.status === 'active');
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Avatar name={person.name} size={56} />
        <View style={{ flex: 1 }}>
          <T variant="title" accessibilityRole="header">{person.name}</T>
          <T soft>{person.title}</T>
        </View>
      </View>
      <MonthSwitcher month={month} onChange={setMonth} />
      <MonthCalendar employeeId={person.id} month={month} onDay={(date) => router.push({ pathname: '/day/[date]', params: { date, employee: person.id } })} />
      <Group>
        <Row first title="Registered phone" value={phone?.label ?? 'Not set up yet'} />
        <Row
          title="Allow PIN for punching"
          detail="Only if their phone has no fingerprint or face unlock. A PIN is easy to share."
          right={
            <Switch
              accessibilityLabel="Allow PIN for punching"
              value={person.pinAllowed}
              onValueChange={(on) => void setPinAllowed(person, on)}
              trackColor={{ false: '#C9D4D0', true: color.brand }}
              thumbColor="#FFFFFF"
            />
          }
        />
      </Group>
    </Screen>
  );
}
