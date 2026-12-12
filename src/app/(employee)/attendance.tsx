import { router } from 'expo-router';
import { useState } from 'react';

import { MonthCalendar, MonthSwitcher } from '@/components/attendance';
import { PageTitle, Screen } from '@/components/ui';
import { useStore } from '@/data/store';
import { monthOf } from '@/lib/dates';

export default function Attendance() {
  const { me, now, reload } = useStore();
  const [month, setMonth] = useState(() => monthOf(now));
  return (
    <Screen top onRefresh={reload}>
      <PageTitle title="Attendance" />
      <MonthSwitcher ahead={1} month={month} onChange={setMonth} />
      <MonthCalendar planning employeeId={me.id} month={month} onDay={(key) => router.push(`/day/${key}`)} />
    </Screen>
  );
}
