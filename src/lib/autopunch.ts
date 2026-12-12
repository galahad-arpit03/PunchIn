import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { AppState, PermissionsAndroid, Platform } from 'react-native';

import Geofence, { type GeofenceStatus } from '../../modules/punchin-geofence/src/PunchinGeofenceModule';
import { supabase } from './supabase';
import type { Office } from './types';

/*
 * Automatic punching. Android watches two circles around the office and tells the
 * PunchIn app when the phone crosses one, even when the app is closed. The phone then
 * sends the punch itself, using a device key instead of the login session.
 */

/** False in Expo Go: only the installed PunchIn app can work in the background. */
export const autoPunchAvailable = Geofence !== null;

let running: Promise<string | null> | null = null;

const keyName = (memberId: string) => `punchin.deviceKey.${memberId}`;

export type Readiness = {
  location: 'always' | 'while-using' | 'no';
  notifications: boolean;
  battery: boolean;
  status: GeofenceStatus | null;
};

export async function readiness(): Promise<Readiness> {
  const fg = await Location.getForegroundPermissionsAsync();
  const bg = fg.status === 'granted' ? await Location.getBackgroundPermissionsAsync() : null;
  const notifications =
    Platform.OS !== 'android' || Number(Platform.Version) < 33
      ? true
      : await PermissionsAndroid.check('android.permission.POST_NOTIFICATIONS' as never);
  const status = Geofence?.status() ?? null;
  return {
    location: bg?.status === 'granted' ? 'always' : fg.status === 'granted' ? 'while-using' : 'no',
    notifications,
    battery: status?.batteryUnrestricted ?? false,
    status,
  };
}

/** Re-reads the phone's settings whenever the app comes back, e.g. from the settings screen. */
export function useReadiness() {
  const [state, setState] = useState<Readiness | null>(null);
  const check = useCallback(() => {
    // Wait for a sync already under way (the app just came back), so the status shown is current.
    Promise.resolve(running)
      .catch(() => null)
      .then(readiness)
      .then(setState)
      .catch(() => setState(null));
  }, []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && check());
    return () => sub.remove();
  }, [check]);
  return [state, check] as const;
}

/** Everything in place: allowed all the time, and the office circles registered without a problem. */
export const isOn = (r: Readiness | null) =>
  !!r && r.location === 'always' && !!r.status?.watching && !r.status.problem;

export async function askLocationAlways() {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') return false;
  // Android 11 and later open the settings screen here, where people pick "Allow all the time".
  const bg = await Location.requestBackgroundPermissionsAsync();
  return bg.status === 'granted';
}

export async function askNotifications() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  return (await PermissionsAndroid.request('android.permission.POST_NOTIFICATIONS' as never)) === 'granted';
}

/** Opens Google's dialog to turn on location and Google location accuracy, which geofencing needs. */
export async function turnOnLocationAccuracy() {
  try {
    await Location.enableNetworkProviderAsync();
    return true;
  } catch {
    return false; // declined
  }
}

export const askBattery = () => Geofence?.allowBackground();

/**
 * Makes the phone watch the right office for the right person. Safe to call often:
 * nothing changes on the phone unless the office or the device key did.
 */
export function syncAutoPunch(memberId: string, office: Office | null) {
  // One at a time: two at once could each register the phone, and the server keeps only the last key.
  const next = (running ?? Promise.resolve(null)).catch(() => null).then(() => sync(memberId, office));
  running = next;
  return next;
}

async function sync(memberId: string, office: Office | null) {
  if (!Geofence) return null;
  if (Geofence.status().deviceRejected) localStorage.removeItem(keyName(memberId));
  if (!office) {
    await Geofence.stop();
    return 'No office set yet';
  }
  const bg = await Location.getBackgroundPermissionsAsync();
  if (bg.status !== 'granted') return 'Location isn’t allowed all the time';

  let deviceKey = localStorage.getItem(keyName(memberId));
  if (!deviceKey) {
    const { data, error } = await supabase.rpc('register_device');
    if (error || !data) return 'Couldn’t register this phone. Check your internet';
    deviceKey = data;
    localStorage.setItem(keyName(memberId), deviceKey);
  }
  return Geofence.start({
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    apiKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    deviceKey,
    office,
  });
}

/** On log out: stop watching, and make the server forget this phone's key. */
export async function stopAutoPunch(memberId: string | undefined) {
  if (!Geofence) return;
  await Geofence.stop();
  if (!memberId) return;
  const key = localStorage.getItem(keyName(memberId));
  localStorage.removeItem(keyName(memberId));
  if (key) await supabase.rpc('forget_device', { device_key: key });
}
