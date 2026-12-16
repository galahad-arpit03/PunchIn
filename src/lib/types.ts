export type PunchType = 'in' | 'out';
export type PunchSource = 'auto' | 'manual' | 'corrected';

/** An automatic arrival waits for the person to confirm it. After `confirmBy` only the admin can decide. */
export type Review = 'waiting' | 'confirmed' | 'approved' | 'rejected';

export type Punch = { id: string; type: PunchType; at: number; source: PunchSource; review?: Review; confirmBy?: number };

/** An automatic arrival that was, or still is, waiting for a decision. */
export type Arrival = Punch & { employeeId: string; dayKey: string; review: Review; confirmBy: number };

/** `biometric` is a fingerprint or face. `pin` only where the admin allowed it. */
export type PhoneUnlock = 'biometric' | 'pin';

export type Phone = {
  id: string;
  memberId: string;
  status: 'pending' | 'active';
  unlock: PhoneUnlock;
  label: string;
  /** The person's current phone, set up again. */
  samePhone: boolean;
  /** A colleague who already punches with this phone. */
  sharedWith: string | null;
};

export type WfhDay = { employeeId: string; dayKey: string; status: 'pending' | 'approved' | 'rejected' };

export type Office = {
  name: string;
  latitude: number;
  longitude: number;
  /** Manual punches are accepted, and auto punch-in happens, inside this distance (metres). */
  punchRadius: number;
  /** Auto punch-out happens beyond this distance (metres). */
  exitRadius: number;
};

export type Rules = {
  requiredMinutes: number;
  /** Days of the week that are off. 0 is Sunday. */
  weeklyOff: number[];
};

export type Member = {
  id: string;
  name: string;
  title: string;
  email: string;
  role: 'admin' | 'employee';
  status: 'pending' | 'active';
  /** Day they joined. Earlier days are not counted as absent. */
  joined: string;
  /** May punch with the phone's PIN, because the phone has no fingerprint or face unlock. */
  pinAllowed: boolean;
};

export type DayStatus = 'full' | 'half' | 'incomplete' | 'absent' | 'wfh' | 'off' | 'ongoing' | 'upcoming' | 'before';

export type DaySummary = {
  status: DayStatus;
  firstIn?: number;
  lastOut?: number;
  /** Last punch-out minus first punch-in. While at work, now minus first punch-in. */
  minutes: number;
  isIn: boolean;
};

export type Correction = {
  id: string;
  employeeId: string;
  dayKey: string;
  type: PunchType;
  at: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
};
