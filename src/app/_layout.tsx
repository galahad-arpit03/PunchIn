import { Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold, useFonts } from '@expo-google-fonts/figtree';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Startup } from '@/components/startup';
import { ToastHost } from '@/components/toast';
import { StoreProvider, useStore } from '@/data/store';
import { color, font } from '@/lib/theme';

export default function RootLayout() {
  const [loaded, error] = useFonts({ Figtree_400Regular, Figtree_500Medium, Figtree_600SemiBold });
  if (!loaded && !error) return <View style={{ flex: 1, backgroundColor: color.page }} />;

  return (
    <SafeAreaProvider>
      <StoreProvider>
        <StatusBar style="dark" />
        <Screens />
        <ToastHost />
      </StoreProvider>
    </SafeAreaProvider>
  );
}

/** Which screens exist depends on who is using the app. The database enforces the same rules. */
function Screens() {
  const { status, signedIn } = useStore();
  if (status === 'loading' || status === 'offline' || status === 'unconfigured') return <Startup status={status} />;

  const outside = status === 'signedOut' || status === 'noCompany';
  const employee = status === 'employee';
  const admin = status === 'admin';
  const hidden = { headerShown: false };

  return (
    <Stack
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: color.page },
        headerTintColor: color.ink,
        headerTitleStyle: { fontFamily: font.semibold, fontSize: 18 },
        contentStyle: { backgroundColor: color.page },
      }}>
      <Stack.Protected guard={outside}>
        <Stack.Screen name="index" options={hidden} />
        <Stack.Screen name="join" options={{ title: '' }} />
        <Stack.Screen name="create-company" options={{ title: '' }} />
      </Stack.Protected>
      <Stack.Protected guard={outside && !signedIn}>
        <Stack.Screen name="login" options={{ title: '' }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'pending'}>
        <Stack.Screen name="pending" options={hidden} />
      </Stack.Protected>
      <Stack.Protected guard={employee}>
        <Stack.Screen name="(employee)" options={hidden} />
        <Stack.Screen name="correction" options={{ title: 'Request a correction' }} />
        <Stack.Screen name="my-requests" options={{ title: 'My requests' }} />
        <Stack.Screen name="auto-punch" options={{ title: 'Automatic punching' }} />
      </Stack.Protected>
      <Stack.Protected guard={admin}>
        <Stack.Screen name="(admin)" options={hidden} />
        <Stack.Screen name="person/[id]" options={{ title: 'Attendance' }} />
        <Stack.Screen name="office" options={{ title: 'Office location' }} />
        <Stack.Screen name="rules" options={{ title: 'Attendance rules' }} />
        <Stack.Screen name="report" options={{ title: 'Monthly report' }} />
      </Stack.Protected>
      <Stack.Protected guard={employee || admin}>
        <Stack.Screen name="day/[date]" options={{ title: 'Day details' }} />
        <Stack.Screen name="change-password" options={{ title: '' }} />
      </Stack.Protected>
    </Stack>
  );
}
