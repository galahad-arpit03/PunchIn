import { router } from 'expo-router';
import { useState } from 'react';

import { NoPeople } from '@/components/no-people';
import { Avatar, Empty, Field, Group, PageTitle, Row, Screen } from '@/components/ui';
import { useStore } from '@/data/store';

export default function People() {
  const { employees, reload } = useStore();
  const [query, setQuery] = useState('');
  const shown = employees.filter((e) => `${e.name} ${e.title}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <Screen top onRefresh={reload}>
      <PageTitle title="People" detail={`${employees.length} in your company`} />
      {employees.length === 0 ? <NoPeople /> : <>
      <Field label="Search" value={query} onChangeText={setQuery} placeholder="Name or job title" autoCorrect={false} />
      {shown.length === 0 ? (
        <Empty icon="search" title="No matches" detail={`Nobody matches “${query.trim()}”.`} />
      ) : (
        <Group>
          {shown.map((e, i) => (
            <Row key={e.id} first={i === 0} left={<Avatar name={e.name} />} title={e.name} detail={e.title} onPress={() => router.push(`/person/${e.id}`)} />
          ))}
        </Group>
      )}
      </>}
    </Screen>
  );
}
