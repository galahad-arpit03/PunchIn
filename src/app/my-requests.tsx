import { Empty, Group, Row, Screen } from '@/components/ui';
import { useStore } from '@/data/store';
import { dateFromKey, formatShortDate, formatTime } from '@/lib/dates';

const label = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

export default function MyRequests() {
  const { me, corrections } = useStore();
  const mine = corrections.filter((c) => c.employeeId === me.id);
  return (
    <Screen>
      {mine.length === 0 ? (
        <Empty icon="inbox" title="No requests yet" detail="If a punch is missing, open that day in Attendance and request a correction." />
      ) : (
        <Group>
          {mine.map((c, i) => (
            <Row key={c.id} first={i === 0} title={`Punch-${c.type} at ${formatTime(c.at)}`} detail={formatShortDate(dateFromKey(c.dayKey))} value={label[c.status]} />
          ))}
        </Group>
      )}
    </Screen>
  );
}
