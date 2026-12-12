import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { MonthSwitcher, countedStatuses as columns, statusLabel, useMonth, useMonthCounts } from '@/components/attendance';
import { Group, Screen, T } from '@/components/ui';
import { StatusMark } from '@/components/visuals';
import { useStore } from '@/data/store';
import { monthOf } from '@/lib/dates';
import { color, space } from '@/lib/theme';

export default function Report() {
  const { employees, now } = useStore();
  const [month, setMonth] = useState(() => monthOf(now));
  const counts = useMonthCounts();
  const ready = useMonth(month);
  return (
    <Screen>
      <MonthSwitcher month={month} onChange={setMonth} />
      <View style={styles.legend}>
        {columns.map((c) => (
          <View key={c} style={styles.key}>
            <StatusMark status={c} size={12} />
            <T variant="small" soft>{statusLabel[c]}</T>
          </View>
        ))}
      </View>
      <Group>
        <View style={styles.row}>
          <T variant="small" soft style={{ flex: 1 }}>Days this month</T>
          {columns.map((c) => <View key={c} style={styles.cell}><StatusMark status={c} size={12} /></View>)}
        </View>
        {employees.map((e) => {
          const row = counts(e.id, month);
          return (
            <Pressable
              key={e.id} accessibilityRole="button" onPress={() => router.push(`/person/${e.id}`)}
              accessibilityLabel={`${e.name}. ${columns.map((c) => `${statusLabel[c]} ${row[c]}`).join(', ')}`}
              style={({ pressed }) => [styles.row, styles.line, pressed && { backgroundColor: color.page }]}>
              <T variant="label" style={{ flex: 1 }}>{e.name}</T>
              {columns.map((c) => (
                <View key={c} style={styles.cell}><T soft={row[c] === 0}>{ready ? row[c] : '–'}</T></View>
              ))}
            </Pressable>
          );
        })}
      </Group>
    </Screen>
  );
}

const styles = StyleSheet.create({
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.m, rowGap: space.xs },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, paddingHorizontal: space.m },
  line: { borderTopWidth: 1, borderTopColor: color.line },
  cell: { width: 34, alignItems: 'center' },
});
