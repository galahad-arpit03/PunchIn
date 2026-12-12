import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/logo';
import { Button, T } from '@/components/ui';
import { ZoneDiagram } from '@/components/visuals';
import { useStore } from '@/data/store';
import { color, radius, space } from '@/lib/theme';

export default function Welcome() {
  const { signedIn, logOut } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.page, { paddingTop: insets.top + space.l, paddingBottom: insets.bottom + space.l }]}>
      <Logo />
      <View style={styles.middle}>
        <View style={styles.zone}><ZoneDiagram punchRadius={130} exitRadius={230} /></View>
        <View style={{ gap: space.s }}>
          <T variant="title" accessibilityRole="header">Attendance that records itself</T>
          <T soft>Walk into the office and you’re punched in. Leave, and you’re punched out.</T>
        </View>
      </View>
      <View style={{ gap: space.s }}>
        <Button label="Join with a company code" onPress={() => router.push('/join')} />
        {signedIn ? (
          <>
            <Button label="Set up a new company" kind="secondary" onPress={() => router.push('/create-company')} />
            <Button label="Log out" kind="quiet" onPress={logOut} />
          </>
        ) : (
          <>
            <Button label="Log in" kind="secondary" onPress={() => router.push('/login')} />
            <Button label="Set up a new company" kind="quiet" onPress={() => router.push('/create-company')} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 20, width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: color.page },
  middle: { flex: 1, justifyContent: 'center', gap: space.l },
  zone: { borderRadius: radius.l, overflow: 'hidden' },
});
