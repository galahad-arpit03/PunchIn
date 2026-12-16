import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useStore } from '@/data/store';
import {
  dateFromKey, daysInMonth, formatDuration, formatLongDate, formatTime, monthId, monthName, monthOf, sameMonth, shiftMonth, type Month,
} from '@/lib/dates';
import { color, font, radius, space } from '@/lib/theme';
import type { DayStatus, Punch, PunchSource, Review } from '@/lib/types';
import { Group, Icon, IconButton, Row, T } from './ui';
import { StatusMark } from './visuals';

export const statusLabel: Record<DayStatus, string> = {
  full: 'Full day', half: 'Half day', incomplete: 'Incomplete', absent: 'Absent', wfh: 'Work from home', off: 'Weekly off', ongoing: 'In progress', upcoming: 'No punches yet', before: 'Before joining',
};
const sourceLabel: Record<PunchSource, string> = { auto: 'Automatic', manual: 'Manual', corrected: 'Corrected' };
const reviewLabel: Record<Review, string> = {
  waiting: 'not confirmed', confirmed: 'confirmed', approved: 'approved by admin', rejected: 'rejected, not counted',
};
const punchDetail = (p: Punch) => sourceLabel[p.source] + (p.review ? `, ${reviewLabel[p.review]}` : '');
export const countedStatuses = ['full', 'half', 'wfh', 'incomplete', 'absent'] as const;

export function StatusTag({ status }: { status: DayStatus }) {
  return (
    <View style={styles.tag}>
      <StatusMark status={status} size={12} />
      <T variant="small" style={{ fontFamily: font.medium }}>{statusLabel[status]}</T>
    </View>
  );
}

export function MonthSwitcher({ month, onChange, ahead = 0 }: { month: Month; onChange: (m: Month) => void; ahead?: number }) {
  const { now } = useStore();
  const current = monthOf(now);
  return (
    <View style={styles.switcher}>
      <IconButton name="chevron-left" label="Previous month" disabled={sameMonth(month, shiftMonth(current, -3))} onPress={() => onChange(shiftMonth(month, -1))} />
      <T variant="heading">{monthName(month)}</T>
      <IconButton name="chevron-right" label="Next month" disabled={sameMonth(month, shiftMonth(current, ahead))} onPress={() => onChange(shiftMonth(month, 1))} />
    </View>
  );
}

/** Fetches a month the first time a screen shows it. */
export function useMonth(month: Month) {
  const { loadMonth, loadedMonths } = useStore();
  const id = monthId(month);
  const ready = loadedMonths.includes(id);
  useEffect(() => {
    if (!ready) loadMonth(id);
  }, [id, ready, loadMonth]);
  return ready;
}

export function useMonthCounts() {
  const { summary, today } = useStore();
  return (employeeId: string, month: Month) => {
    const counts = { full: 0, half: 0, wfh: 0, incomplete: 0, absent: 0 };
    for (const key of daysInMonth(month)) {
      if (key > today) break; // Planned days are not attendance yet.
      const { status } = summary(employeeId, key);
      if (status in counts) counts[status as keyof typeof counts] += 1;
    }
    return counts;
  };
}

type CalendarProps = {
  employeeId: string; month: Month; onDay: (key: string) => void;
  /** Lets people open coming days, to plan work from home. */
  planning?: boolean;
};

/** Calendar with a legend that doubles as the month's totals. */
export function MonthCalendar({ employeeId, month, onDay, planning }: CalendarProps) {
  const { summary, today } = useStore();
  const ready = useMonth(month);
  const counts = useMonthCounts()(employeeId, month);
  const days = daysInMonth(month);
  const blanks = (dateFromKey(days[0]).getDay() + 6) % 7;
  const cells = [...Array<null>(blanks).fill(null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  return (
    <View style={{ gap: space.l, opacity: ready ? 1 : 0.35 }}>
      <View>
        <View style={styles.week}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <T key={i} variant="small" soft center style={styles.weekday}>{d}</T>
          ))}
        </View>
        {weeks.map((week, w) => (
          <View key={w} style={styles.week}>
            {week.map((key, i) => {
              if (!key) return <View key={i} style={styles.cell} />;
              const status = ready ? summary(employeeId, key).status : 'upcoming';
              const off = status === 'off' || status === 'before';
              const known = !off && (key <= today || status === 'wfh');
              const open = known || (!!planning && !off && key > today);
              const isToday = key === today;
              return (
                <Pressable
                  key={key}
                  disabled={!open}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatLongDate(dateFromKey(key))}, ${statusLabel[status]}`}
                  onPress={() => onDay(key)}
                  style={({ pressed }) => [styles.cell, pressed && { backgroundColor: color.brandTint }, isToday && styles.today]}>
                  <T maxFontSizeMultiplier={1.2} tint={known ? color.ink : '#73827D'} style={isToday && { fontFamily: font.semibold }}>
                    {dateFromKey(key).getDate()}
                  </T>
                  <View style={{ height: 10 }}>{open && <StatusMark status={status} />}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {countedStatuses.map((s) => (
          <View key={s} style={styles.legendItem} accessible accessibilityLabel={`${statusLabel[s]}: ${counts[s]}`}>
            <StatusMark status={s} size={12} />
            <T variant="small" soft style={{ flex: 1 }}>{statusLabel[s]}</T>
            <T variant="label">{counts[s]}</T>
          </View>
        ))}
      </View>
    </View>
  );
}

export function Timeline({ punches }: { punches: Punch[] }) {
  return (
    <Group>
      {punches.map((p, i) => (
        <Row
          key={p.id}
          first={i === 0}
          left={<Icon name={p.type === 'in' ? 'log-in' : 'log-out'} tint={p.type === 'in' ? color.full : color.inkSoft} />}
          title={p.type === 'in' ? 'Punched in' : 'Punched out'}
          detail={punchDetail(p)}
          value={formatTime(p.at)}
        />
      ))}
    </Group>
  );
}

/** The three facts that decide a day. */
export function DayFacts({ firstIn, lastOut, minutes }: { firstIn?: number; lastOut?: number; minutes: number }) {
  const facts = [
    ['First in', firstIn ? formatTime(firstIn) : '–'],
    ['Last out', lastOut ? formatTime(lastOut) : '–'],
    ['Total', minutes ? formatDuration(minutes) : '–'],
  ];
  return (
    <View style={styles.facts}>
      {facts.map(([label, value]) => (
        <View key={label} style={{ flex: 1 }} accessible accessibilityLabel={`${label}: ${value}`}>
          <T variant="small" soft>{label}</T>
          <T variant="label">{value}</T>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  tag: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  switcher: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: -10 },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, paddingBottom: space.s },
  cell: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: radius.s },
  today: { borderWidth: 1.5, borderColor: color.brand },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, rowGap: space.s },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.s, width: '46%' },
  facts: { flexDirection: 'row', gap: space.m },
});
