import { ActivityIndicator, View } from 'react-native';

import { useStore } from '@/data/store';
import { color, space } from '@/lib/theme';
import { LogoMark } from './logo';
import { Button, T } from './ui';

/** Shown before we know who is using the app, or when we can't find out. */
export function Startup({ status }: { status: 'loading' | 'offline' | 'unconfigured' }) {
  const { retry } = useStore();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.xl, backgroundColor: color.page }}>
      <LogoMark size={72} />
      {status === 'loading' && <ActivityIndicator color={color.brand} accessibilityLabel="Loading" />}
      {status === 'offline' && (
        <>
          <T variant="heading" center>Can’t reach PunchIn</T>
          <T soft center>Check your internet connection and try again.</T>
          <Button label="Try again" onPress={retry} />
        </>
      )}
      {status === 'unconfigured' && (
        <>
          <T variant="heading" center>Almost ready</T>
          <T soft center>The Supabase details are missing. Fill in the .env file on the computer, then restart the app.</T>
        </>
      )}
    </View>
  );
}
