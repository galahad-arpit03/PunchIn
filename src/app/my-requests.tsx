import { Empty, Group, Row, Screen } from '@/components/ui';
import { useStore } from '@/data/store';
import { dateFromKey, formatShortDate, formatTime } from '@/lib/dates';

const label = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

export default function MyRequests() {
  const { me, corrections, wfhDays } = useStore();
  const mine = [
    ...corrections.filter((c) => c.employeeId === me.id)
      .map((c) => ({ key: c.id, day: c.dayKey, title: `Punch-${c.type} at ${formatTime(c.at)}`, status: c.status })),
    ...wfhDays.filter((w) => w.employeeId === me.id)
      .map((w) => ({ key: `wfh ${w.dayKey}`, day: w.dayKey, title: 'Work from home', status: w.status })),
  ].sort((a, b) => b.day.localeCompare(a.day));
  return (
    <Screen>
      {mine.length === 0 ? (
        <Empty icon="inbox" title="No requests yet" detail="Open a day in Attendance to correct a missing punch or ask to work from home." />
      ) : (
        <Group>
          {mine.map((r, i) => (
            <Row key={r.key} first={i === 0} title={r.title} detail={formatShortDate(dateFromKey(r.day))} value={label[r.status]} />
          ))}
        </Group>
      )}
    </Screen>
  );
}
