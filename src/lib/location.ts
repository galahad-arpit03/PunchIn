import * as Location from 'expo-location';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import type { Fix } from './attendance';

export type LocationState =
  | { kind: 'checking' }
  | { kind: 'ask' } // never asked, or asked once and refused
  | { kind: 'blocked' } // refused for good: only phone settings can change it
  | { kind: 'off' } // location turned off for the whole phone
  | { kind: 'failed' }
  | { kind: 'ready'; fix: Fix };

const toFix = (l: Location.LocationObject): Fix => ({
  latitude: l.coords.latitude,
  longitude: l.coords.longitude,
  accuracy: l.coords.accuracy,
  mocked: l.mocked,
  at: l.timestamp,
});

const FRESH = 20_000;

/** Waits for a reading, but never longer than `ms`. */
function within<T>(ms: number, work: Promise<T>) {
  return Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}

/**
 * Follows the phone's position while `active` (the screen is open and the app in front).
 * Nothing runs in the background and nothing is stored.
 */
export function usePhoneLocation(active: boolean) {
  const [state, setState] = useState<LocationState>({ kind: 'checking' });
  const [attempt, setAttempt] = useState(0);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const latest = useRef<Fix | null>(null);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setForeground(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!active || !foreground) return;
    let watch: Location.LocationSubscription | null = null;
    let stopped = false;
    const set = (next: LocationState) => !stopped && setState(next);
    (async () => {
      set({ kind: 'checking' });
      const permission = await Location.getForegroundPermissionsAsync();
      if (permission.status !== 'granted') return set({ kind: permission.canAskAgain ? 'ask' : 'blocked' });
      if (!(await Location.hasServicesEnabledAsync())) return set({ kind: 'off' });
      watch = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 },
        (l) => {
          latest.current = toFix(l);
          set({ kind: 'ready', fix: latest.current });
        },
        () => set({ kind: 'failed' }),
      );
      if (stopped) watch.remove();
    })().catch(() => set({ kind: 'failed' }));
    return () => {
      stopped = true;
      watch?.remove();
    };
  }, [active, foreground, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return {
    state,
    retry,
    async allow() {
      await Location.requestForegroundPermissionsAsync();
      retry();
    },
    async turnOn() {
      try {
        if (Platform.OS === 'android') await Location.enableNetworkProviderAsync();
        else await Linking.openSettings();
      } catch {
        // Refused in the dialog. The notice stays up.
      }
      retry();
    },
    openSettings: () => Linking.openSettings(),
    /** A reading taken just now, for a punch. Falls back to one from the last few seconds. */
    async freshFix(): Promise<Fix | null> {
      try {
        return toFix(await within(15_000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })));
      } catch {
        const recent = latest.current;
        return recent && Date.now() - recent.at < FRESH ? recent : null;
      }
    },
  };
}

/** One reading, asking for permission if needed. For setting the office location. */
export async function currentPosition(): Promise<Fix | 'denied' | 'failed'> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return 'denied';
    return toFix(await within(20_000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest })));
  } catch {
    return 'failed';
  }
}
