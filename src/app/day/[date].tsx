import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { DayFacts, StatusTag, Timeline } from '@/components/attendance';
import { Button, Empty, Notice, PageTitle, Screen, Section } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { dateFromKey, formatLongDate, formatTime } from '@/lib/dates';
import { space } from '@/lib/theme';

export default function Day() {
  const { date, employee } = useLocalSearchParams<{ date: string; employee?: string }>();
  const { me, today, employees, summary, dayPunches, corrections, isWfh, setWfh } = useStore();
  const [busy, run] = useBusy();
  const person = employees.find((e) => e.id === employee);
  const id = person?.id ?? me.id;
  const day = summary(id, date);
  const punches = dayPunches(id, date);
  const pending = corrections.find((c) => c.employeeId === id && c.dayKey === date && c.status === 'pending');
  const canRequest = !person && day.status !== 'off' && date < today && !pending && day.status !== 'full' && day.status !== 'wfh';
  const wfh = isWfh(id, date);
  const canPlan = !person && date >= today;

  return (
    <Screen
      footer={canPlan ? (
        <Button kind="secondary" icon="home" label={wfh ? 'Remove work from home' : 'Mark as work from home'} busy={busy} onPress={() => run(() => setWfh(date, !wfh))} />
      ) : canRequest && (
        <Button kind="secondary" label="Request a correction" onPress={() => router.push({ pathname: '/correction', params: { date } })} />
      )}>
      <View style={{ gap: space.m }}>
        <PageTitle title={formatLongDate(dateFromKey(date))} detail={person?.name} />
        {day.status !== 'upcoming' && <StatusTag status={day.status} />}
      </View>
      {pending && (
        <Notice icon="clock" title="Correction pending" detail={`Punch-${pending.type} at ${formatTime(pending.at)}, waiting for the admin.`} />
      )}
      {punches.length > 0 && day.status !== 'wfh' ? (
        <>
          <DayFacts firstIn={day.firstIn} lastOut={day.lastOut} minutes={day.minutes} />
          {day.status === 'incomplete' && !pending && (
            <Notice title="Final punch-out is missing" detail="The total can’t be worked out until it’s corrected." />
          )}
          <Section title="Activity"><Timeline punches={punches} /></Section>
        </>
      ) : (
        <Empty
          icon={wfh ? 'home' : 'calendar'}
          title={wfh ? 'Work from home' : date > today ? 'Nothing planned' : 'No punches'}
          detail={wfh ? 'No times are counted on this day.' : date > today ? 'Working from home? Mark it so your admin knows.' : 'Nothing was recorded on this day.'}
        />
      )}
    </Screen>
  );
}
