import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, PageTitle, Screen, Segmented, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { dateFromKey, formatLongDate, parseClock, timeOn } from '@/lib/dates';
import { color, font, space } from '@/lib/theme';
import type { PunchType } from '@/lib/types';

export default function CorrectionForm() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { me, summary, requestCorrection } = useStore();
  const [busy, run] = useBusy();
  const day = summary(me.id, date);
  const [type, setType] = useState<PunchType>(day.firstIn ? 'out' : 'in');
  const [hour, setHour] = useState('');
  const [minute, setMinute] = useState('');
  const [half, setHalf] = useState<'AM' | 'PM'>(day.firstIn ? 'PM' : 'AM');
  const [reason, setReason] = useState('');
  const [tried, setTried] = useState(false);

  const clock = parseClock(hour, minute, half);
  const at = clock && timeOn(date, clock.hour, clock.minute);
  let timeError: string | null = null;
  if (!at) timeError = 'Enter a time, like 6:45';
  else if (type === 'out' && day.firstIn && at <= day.firstIn) timeError = 'Punch-out must be after the first punch-in';
  const reasonError = reason.trim().length < 5 ? 'Tell your admin what happened' : null;

  const submit = async () => {
    setTried(true);
    if (!clock || timeError || reasonError) return;
    if (await run(() => requestCorrection(date, type, clock, reason.trim()))) router.back();
  };

  return (
    <Screen footer={<Button label="Send request" busy={busy} onPress={submit} />}>
      <PageTitle title={formatLongDate(dateFromKey(date))} detail="Which punch is missing or wrong?" />
      <Segmented
        label="Punch type" value={type}
        onChange={(next) => { setType(next); setHalf(next === 'in' ? 'AM' : 'PM'); }}
        options={[{ value: 'in', label: 'Punch-in' }, { value: 'out', label: 'Punch-out' }]}
      />
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
          <View style={{ flex: 1 }}>
            <Field label="Hour" value={hour} onChangeText={setHour} keyboardType="number-pad" maxLength={2} placeholder="6" style={{ textAlign: 'center' }} />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Minute" value={minute} onChangeText={setMinute} keyboardType="number-pad" maxLength={2} placeholder="45" style={{ textAlign: 'center' }} />
          </View>
          <View style={{ flex: 1.3 }}>
            <Segmented label="AM or PM" value={half} onChange={setHalf} options={[{ value: 'AM', label: 'AM' }, { value: 'PM', label: 'PM' }]} />
          </View>
        </View>
        {tried && timeError && <T variant="small" tint={color.absent} style={{ fontFamily: font.regular }}>{timeError}</T>}
      </View>
      <Field
        label="Reason" value={reason} onChangeText={setReason} error={tried ? reasonError : null}
        placeholder="My phone battery died" multiline style={{ minHeight: 104, textAlignVertical: 'top' }}
      />
    </Screen>
  );
}
