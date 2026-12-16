import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Avatar, Button, Empty, Group, PageTitle, Screen, Section, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { dateFromKey, formatShortDate, formatTime } from '@/lib/dates';
import { color, space } from '@/lib/theme';
import type { Phone } from '@/lib/types';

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

/** Why this phone needs a decision, so an ordinary reinstall looks different from a stranger's phone. */
function phoneReason(phone: Phone, nameOf: (id: string) => string) {
  const sharer = phone.sharedWith && `${nameOf(phone.sharedWith)} already punches with this phone.`;
  const reason = phone.samePhone
    ? 'Same phone, set up again. This happens after reinstalling the app or adding a fingerprint. Check who added it.'
    : sharer ? null : 'A different phone. Approving it stops the old one from punching.';
  return [sharer, reason].filter(Boolean).join(' ');
}

export default function Requests() {
  const { waiting, employees, decideArrival, decidePhone, decideWfh, decideCorrection, decideJoin, reload } = useStore();
  const nameOf = (id: string) => employees.find((e) => e.id === id)?.name ?? 'Unknown';
  const dayOf = (key: string) => formatShortDate(dateFromKey(key));

  return (
    <Screen top onRefresh={reload}>
      <PageTitle title="Requests" />
      {waiting.count === 0 && (
        <Empty icon="check-circle" title="All caught up" detail="Corrections, work from home, phone changes, unconfirmed arrivals and new people will appear here." />
      )}
      {waiting.arrivals.length > 0 && (
        <Section title="Arrivals not confirmed">
          <Group>
            {waiting.arrivals.map((a, i) => (
              <Item
                key={a.id} first={i === 0} yes="Approve" no="Reject" name={nameOf(a.employeeId)}
                detail={`${dayOf(a.dayKey)}, punched in automatically at ${formatTime(a.at)}`}
                onDecide={(ok) => decideArrival(a.id, ok)}>
                <T variant="small" soft>Nobody confirmed it with a fingerprint or face. It counts unless you reject it.</T>
              </Item>
            ))}
          </Group>
        </Section>
      )}
      {waiting.phones.length > 0 && (
        <Section title="Phones">
          <Group>
            {waiting.phones.map((p, i) => (
              <Item key={p.id} first={i === 0} yes="Approve" no="Reject" name={nameOf(p.memberId)} detail={p.label} onDecide={(ok) => decidePhone(p.id, ok)}>
                <T variant="small" soft>{phoneReason(p, nameOf)}</T>
              </Item>
            ))}
          </Group>
        </Section>
      )}
      {waiting.wfh.length > 0 && (
        <Section title="Work from home">
          <Group>
            {waiting.wfh.map((w, i) => (
              <Item key={`${w.employeeId} ${w.dayKey}`} first={i === 0} yes="Approve" no="Reject" name={nameOf(w.employeeId)} detail={dayOf(w.dayKey)} onDecide={(ok) => decideWfh(w, ok)} />
            ))}
          </Group>
        </Section>
      )}
      {waiting.corrections.length > 0 && (
        <Section title="Corrections">
          <Group>
            {waiting.corrections.map((c, i) => (
              <Item
                key={c.id} first={i === 0} yes="Approve" no="Reject" name={nameOf(c.employeeId)}
                detail={`${dayOf(c.dayKey)}, punch-${c.type} at ${formatTime(c.at)}`}
                onDecide={(ok) => decideCorrection(c.id, ok)}>
                <T>{c.reason}</T>
              </Item>
            ))}
          </Group>
        </Section>
      )}
      {waiting.joins.length > 0 && (
        <Section title="New people">
          <Group>
            {waiting.joins.map((j, i) => (
              <Item key={j.id} first={i === 0} yes="Approve" no="Decline" name={j.name} detail={j.email} onDecide={(ok) => decideJoin(j, ok)} />
            ))}
          </Group>
        </Section>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { padding: space.m, gap: 14 },
  line: { borderTopWidth: 1, borderTopColor: color.line },
});
