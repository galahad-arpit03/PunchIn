import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Empty, Group, PageTitle, Screen, Segmented, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { dateFromKey, formatShortDate, formatTime } from '@/lib/dates';
import { color, space } from '@/lib/theme';

type ItemProps = { name: string; detail: string; children?: ReactNode; first: boolean; yes: string; no: string; onDecide: (ok: boolean) => Promise<boolean> };

function Item({ name, detail, children, first, yes, no, onDecide }: ItemProps) {
  const [busy, run] = useBusy();
  return (
    <View style={[styles.item, !first && styles.line]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Avatar name={name} />
        <View style={{ flex: 1 }}>
          <T variant="label">{name}</T>
          <T variant="small" soft>{detail}</T>
        </View>
      </View>
      {children}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button compact kind="secondary" label={no} disabled={busy} onPress={() => run(() => onDecide(false))} style={{ flex: 1 }} />
        <Button compact label={yes} busy={busy} onPress={() => run(() => onDecide(true))} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export default function Requests() {
  const { corrections, joinRequests, employees, decideCorrection, decideJoin, reload } = useStore();
  const [tab, setTab] = useState<'corrections' | 'joins'>('corrections');
  const pending = corrections.filter((c) => c.status === 'pending');
  const count = (n: number) => (n ? `  ${n}` : '');

  return (
    <Screen top onRefresh={reload}>
      <PageTitle title="Requests" />
      <Segmented
        label="Request type" value={tab} onChange={setTab}
        options={[
          { value: 'corrections', label: `Corrections${count(pending.length)}` },
          { value: 'joins', label: `New people${count(joinRequests.length)}` },
        ]}
      />
      {tab === 'corrections' && (pending.length === 0 ? (
        <Empty icon="check-circle" title="All caught up" detail="Correction requests will appear here." />
      ) : (
        <Group>
          {pending.map((c, i) => (
            <Item
              key={c.id} first={i === 0} yes="Approve" no="Reject"
              name={employees.find((e) => e.id === c.employeeId)?.name ?? 'Unknown'}
              detail={`${formatShortDate(dateFromKey(c.dayKey))}, punch-${c.type} at ${formatTime(c.at)}`}
              onDecide={(ok) => decideCorrection(c.id, ok)}>
              <T>{c.reason}</T>
            </Item>
          ))}
        </Group>
      ))}
      {tab === 'joins' && (joinRequests.length === 0 ? (
        <Empty icon="check-circle" title="All caught up" detail="People who use your company code will appear here." />
      ) : (
        <Group>
          {joinRequests.map((j, i) => (
            <Item key={j.id} first={i === 0} yes="Approve" no="Decline" name={j.name} detail={j.email} onDecide={(ok) => decideJoin(j, ok)} />
          ))}
        </Group>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { padding: space.m, gap: 14 },
  line: { borderTopWidth: 1, borderTopColor: color.line },
});
