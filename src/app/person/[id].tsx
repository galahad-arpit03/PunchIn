import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { MonthCalendar, MonthSwitcher } from '@/components/attendance';
import { Avatar, Empty, Screen, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { monthOf } from '@/lib/dates';
import { space } from '@/lib/theme';

export default function Person() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { employees, now } = useStore();
  const [month, setMonth] = useState(() => monthOf(now));
  const person = employees.find((e) => e.id === id);
  if (!person) return <Screen><Empty icon="user-x" title="Person not found" detail="They may have been removed from the company." /></Screen>;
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
    </Screen>
  );
}
