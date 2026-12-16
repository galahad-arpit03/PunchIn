import * as Application from 'expo-application';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import type { Phone, PhoneUnlock } from './types';

/*
 * This phone's identity. The phone makes two keys and the server keeps only their hashes:
 * - the auto key, readable in the background, can only send automatic punches
 * - the punch key is released by Android only after a fingerprint or face check, and is needed
 *   for everything done by hand. Android destroys it when a new fingerprint is added, so a
 *   colleague's finger can't be added later without the admin noticing.
 */

/** Browsers have no safe place for the keys, so punching needs the Android app. */
export const phoneSupported = Platform.OS === 'android';

/** Kept outside the safe, because it has to be read without a fingerprint. Nothing here is secret. */
type Saved = {
  /** The server's ID for this phone. Null until the server has answered. */
  id: string | null;
  unlock: PhoneUnlock;
  /** The punch key is gone, e.g. after a new fingerprint. */
  lost?: boolean;
};

const savedName = (memberId: string) => `punchin.phone.${memberId}`;
const autoName = (memberId: string) => `punchin.auto.${memberId}`;
const punchName = (memberId: string) => `punchin.punch.${memberId}`;

const SAFE = { biometric: 'punchin-biometric', pin: 'punchin-pin' };

/** An error whose message can be shown as it is. */
const problem = (message: string) => new Error(message);

const NOT_CONFIRMED = 'Couldn’t confirm it’s you. Try again';
export const PHONE_CHANGED = 'Your phone’s fingerprint or face settings changed. Set up this phone again';

function readSaved(memberId: string): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(savedName(memberId)) ?? 'null');
  } catch {
    return null;
  }
}
const save = (memberId: string, value: Saved) => localStorage.setItem(savedName(memberId), JSON.stringify(value));

export type PhoneState =
  | 'unsupported'
  | 'none' // nothing registered yet: this can become the person's phone
  | 'this' // ready to punch
  | 'waiting' // asked to use this phone, the admin hasn't answered
  | 'other' // another phone is registered
  | 'again'; // this is the phone, but its punch key is gone

/** Where this phone stands, given what the server has for the person. */
export function phoneState(memberId: string, phones: Phone[], pinAllowed: boolean): PhoneState {
  if (!phoneSupported) return 'unsupported';
  const saved = readSaved(memberId);
  const mine = phones.find((p) => p.memberId === memberId && p.id === saved?.id);
  if (mine?.status === 'pending') return 'waiting';
  if (mine) return saved?.lost || (mine.unlock === 'pin' && !pinAllowed) ? 'again' : 'this';
  return phones.some((p) => p.memberId === memberId) ? 'other' : 'none';
}

export const readAutoKey = (memberId: string) => SecureStore.getItemAsync(autoName(memberId));

const codeOf = (error: unknown) => (error as { code?: string })?.code ?? '';

async function askPin(message: string) {
  const answer = await LocalAuthentication.authenticateAsync({ promptMessage: message });
  if (!answer.success) throw problem(NOT_CONFIRMED);
}

/** Asks for a fingerprint, face or (if allowed) PIN. Null means the key no longer exists. */
async function readPunchKey(memberId: string, unlock: PhoneUnlock, message: string) {
  if (unlock === 'pin') {
    await askPin(message);
    return SecureStore.getItemAsync(punchName(memberId), { keychainService: SAFE.pin });
  }
  try {
    return await SecureStore.getItemAsync(punchName(memberId), {
      keychainService: SAFE.biometric, requireAuthentication: true, authenticationPrompt: message,
    });
  } catch (error) {
    // Some phones report a destroyed key as a failure to decrypt, others as a missing value.
    if (/DECRYPT|KEY_STORE/.test(codeOf(error))) return null;
    if (!SecureStore.canUseBiometricAuthentication()) {
      throw problem('Turn on fingerprint or face unlock in your phone’s settings, then try again');
    }
    throw problem(NOT_CONFIRMED);
  }
}

/** Proves that the phone's owner is holding it, and returns the key that punches need. */
export async function unlockPunchKey(memberId: string, message: string) {
  const saved = readSaved(memberId);
  if (!saved) throw problem('Set up this phone first');
  const key = await readPunchKey(memberId, saved.unlock, message);
  if (key) return key;
  save(memberId, { ...saved, lost: true });
  throw problem(PHONE_CHANGED);
}

async function chooseUnlock(pinAllowed: boolean): Promise<PhoneUnlock> {
  if (SecureStore.canUseBiometricAuthentication()) return 'biometric';
  if (!pinAllowed) throw problem('Add a fingerprint in your phone’s settings first. If your phone has none, ask your admin to allow PIN');
  if ((await LocalAuthentication.getEnrolledLevelAsync()) === LocalAuthentication.SecurityLevel.NONE) {
    throw problem('Set a screen lock in your phone’s settings first');
  }
  return 'pin';
}

function phoneLabel() {
  const { Brand, Model } = Platform.constants as { Brand?: string; Model?: string };
  const brand = Brand ? Brand[0].toUpperCase() + Brand.slice(1) : '';
  return (Model?.toLowerCase().startsWith(brand.toLowerCase()) ? Model : `${brand} ${Model ?? ''}`).trim() || 'Android phone';
}

export type PhoneRegistration = { auto_key: string; punch_key: string; phone_label: string; phone_id: string; phone_unlock: PhoneUnlock };

/**
 * Makes this phone's keys and hands them to `send`, which returns the server's ID for the phone.
 * If an earlier try never got an answer, its keys are sent again: the server may already have them.
 */
export async function setUpPhone(memberId: string, pinAllowed: boolean, send: (r: PhoneRegistration) => Promise<string>) {
  const unlock = await chooseUnlock(pinAllowed);
  const before = readSaved(memberId);
  const retry = before && before.id === null && before.unlock === unlock;
  let autoKey = retry ? await readAutoKey(memberId) : null;
  let punchKey = autoKey ? await readPunchKey(memberId, unlock, 'Set up this phone for punching') : null;

  if (!autoKey || !punchKey) {
    autoKey = newKey();
    punchKey = newKey();
    if (unlock === 'pin') {
      await askPin('Set up this phone for punching');
      await SecureStore.setItemAsync(punchName(memberId), punchKey, { keychainService: SAFE.pin });
    } else {
      try {
        await SecureStore.setItemAsync(punchName(memberId), punchKey, {
          keychainService: SAFE.biometric, requireAuthentication: true, authenticationPrompt: 'Set up this phone for punching',
        });
      } catch {
        throw problem(NOT_CONFIRMED);
      }
    }
    await SecureStore.setItemAsync(autoName(memberId), autoKey);
    save(memberId, { id: null, unlock });
  }

  const id = await send({
    auto_key: autoKey, punch_key: punchKey, phone_label: phoneLabel(), phone_id: Application.getAndroidId(), phone_unlock: unlock,
  });
  save(memberId, { id, unlock });
}

const newKey = () => Array.from(Crypto.getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
