import { router } from 'expo-router';

import { Group, Icon, PageTitle, Row, Screen } from '@/components/ui';
import { useStore } from '@/data/store';
import { useShareCode } from '@/lib/share';
import { color } from '@/lib/theme';

export default function Settings() {
  const { company, office, rules, me, logOut, reload } = useStore();
  const shareCode = useShareCode();
  return (
    <Screen top onRefresh={reload}>
      <PageTitle title="Settings" detail={me.email} />
      <Group>
        <Row first title="Company code" detail="Share it so people can join" value={company.code} right={<Icon name="share-2" size={18} tint={color.brand} />} onPress={shareCode} />
      </Group>
      <Group>
        <Row first title="Office location" value={office?.name ?? 'Not set'} onPress={() => router.push('/office')} />
        <Row title="Attendance rules" value={`${rules.requiredMinutes / 60} hours`} onPress={() => router.push('/rules')} />
      </Group>
      <Group><Row first title="Change password" onPress={() => router.push('/change-password')} /></Group>
      <Group><Row first danger title="Log out" onPress={logOut} /></Group>
    </Screen>
  );
}
