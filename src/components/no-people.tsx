import { View } from 'react-native';

import { useStore } from '@/data/store';
import { useShareCode } from '@/lib/share';
import { space } from '@/lib/theme';
import { Button, T } from './ui';

/** First thing a new admin sees: how to get people in. */
export function NoPeople() {
  const { company } = useStore();
  const share = useShareCode();
  return (
    <View style={{ gap: space.m, paddingVertical: space.m }}>
      <View style={{ gap: space.xs }}>
        <T soft>Your company code</T>
        <T variant="display" selectable>{company.code}</T>
        <T soft>People enter this code to join. You approve each one in Requests.</T>
      </View>
      <Button kind="secondary" icon="share-2" label="Share code" onPress={share} />
    </View>
  );
}
