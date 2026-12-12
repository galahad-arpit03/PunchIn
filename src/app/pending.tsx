import { View } from 'react-native';

import { Button, Icon, Screen, T } from '@/components/ui';
import { useBusy, useStore } from '@/data/store';
import { color, space } from '@/lib/theme';

export default function Pending() {
  const { company, reload, cancelJoin, logOut } = useStore();
  const [busy, run] = useBusy();
  return (
    <Screen
      top
      style={{ justifyContent: 'center' }}
      footer={
        <>
          <Button label="Check again" busy={busy} onPress={() => run(reload)} />
          <Button label="Cancel request" kind="quiet" onPress={cancelJoin} />
          <Button label="Log out" kind="quiet" onPress={logOut} />
        </>
      }>
      <View style={{ gap: space.s }}>
        <Icon name="clock" size={36} tint={color.brand} />
        <T variant="title" accessibilityRole="header" style={{ marginTop: space.s }}>Waiting for approval</T>
        <T soft>Your request went to the admin at {company.name}. You can start punching in as soon as they approve it.</T>
      </View>
    </Screen>
  );
}
