import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NoPeople } from '@/components/no-people';
import { Avatar, Button, Group, Notice, PageTitle, Row, Screen, Segmented, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { formatDuration, formatLongDate, formatTime } from '@/lib/dates';
import { space } from '@/lib/theme';
import type { DaySummary } from '@/lib/types';

type Presence = 'in' | 'out' | 'wfh' | 'none';

function describe(presence: Presence, day: DaySummary) {
  if (presence === 'in') return `In since ${formatTime(day.firstIn!)}`;
  if (presence === 'out') return `Left at ${formatTime(day.lastOut!)}`;
  return presence === 'wfh' ? 'Working from home' : 'No punches today';
}

export default function Overview() {
  const { company, now, today, employees, summary, corrections, office, reload } = useStore();
  const [tab, setTab] = useState<Presence>('in');
  const people = employees.map((e) => {
    const day = summary(e.id, today);
    const presence: Presence = day.status === 'wfh' ? 'wfh' : day.isIn ? 'in' : day.firstIn ? 'out' : 'none';
    return { ...e, day, presence };
  });
  const count = (p: Presence) => people.filter((x) => x.presence === p).length;
  const shown = people.filter((p) => p.presence === tab);
  const pending = corrections.filter((c) => c.status === 'pending').length;

  return (
    <Screen top onRefresh={reload}>
      <PageTitle title={company.name} detail={formatLongDate(now)} />
      {!office && (
        <Notice
          icon="map-pin"
          title="Set your office location"
          detail="Nobody can punch in until you do."
          action={<Button compact kind="secondary" label="Set location" onPress={() => router.push('/office')} style={{ alignSelf: 'flex-start', marginTop: space.s }} />}
        />
      )}
      {people.length === 0 ? <NoPeople /> : <><View>
        <T variant="display">{count('in')} of {people.length}</T>
        <T soft>in the office now{count('wfh') > 0 && `, ${count('wfh')} working from home`}</T>
      </View>
      <View style={{ gap: space.m }}>
        <Segmented
          label="Show people who are" value={tab} onChange={setTab}
          options={[
            { value: 'in', label: `In  ${count('in')}` },
            { value: 'out', label: `Left  ${count('out')}` },
            { value: 'wfh', label: `WFH  ${count('wfh')}` },
            { value: 'none', label: `Not in  ${count('none')}` },
          ]}
        />
        {shown.length === 0 ? (
          <T soft center style={{ paddingVertical: space.l }}>Nobody here right now</T>
        ) : (
          <Group>
            {shown.map((p, i) => (
              <Row
                key={p.id}
                first={i === 0}
                left={<Avatar name={p.name} />}
                title={p.name}
                detail={describe(p.presence, p.day)}
                value={p.presence !== 'wfh' && p.day.minutes ? formatDuration(p.day.minutes) : undefined}
                plain
                onPress={() => router.push(`/person/${p.id}`)}
              />
            ))}
          </Group>
        )}
      </View></>}
      <Group>
        <Row first title="Corrections to review" value={pending ? String(pending) : 'None'} onPress={() => router.navigate('/requests')} />
        <Row title="Monthly report" onPress={() => router.push('/report')} />
      </Group>
    </Screen>
  );
}
