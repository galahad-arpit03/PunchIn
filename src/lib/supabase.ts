import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';

import type { Database } from './database.types';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** False until .env is filled in, so the app can explain itself instead of crashing. */
export const isConfigured = url.startsWith('http') && key.length > 0;

export const supabase = createClient<Database>(isConfigured ? url : 'http://localhost', key || 'missing', {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
