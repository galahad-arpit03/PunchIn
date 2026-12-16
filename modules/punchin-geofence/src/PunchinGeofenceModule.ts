import { requireOptionalNativeModule } from 'expo';

export type GeofenceStatus = {
  watching: boolean;
  backgroundLocation: boolean;
  batteryUnrestricted: boolean;
  lastEvent: string | null;
  lastEventAt: number;
  problem: string | null;
  /** The server no longer knows this phone's key, e.g. after the admin approved another phone. */
  deviceRejected: boolean;
};

export type GeofenceConfig = {
  supabaseUrl: string;
  apiKey: string;
  deviceKey: string;
  office: { name: string; latitude: number; longitude: number; punchRadius: number; exitRadius: number };
};

type Native = {
  start(config: GeofenceConfig): Promise<string | null>;
  stop(): Promise<void>;
  status(): GeofenceStatus;
  allowBackground(): void;
};

/** Null in Expo Go and on the web, which can't run code in the background. */
export default requireOptionalNativeModule<Native>('PunchinGeofence');
