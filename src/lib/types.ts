export type PunchType = 'in' | 'out';
export type PunchSource = 'auto' | 'manual' | 'corrected';

export type Punch = { id: string; type: PunchType; at: number; source: PunchSource };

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
