import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL =
  process.env.EXPO_PUBLIC_SUPABASE_URL || 'https://your-project-ref.supabase.co';
export const SUPABASE_ANON_KEY =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || 'your_supabase_anon_key_here';
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL || 'https://she-be-rhe9.onrender.com';
export const WS_BASE_URL =
  process.env.EXPO_PUBLIC_WS_BASE_URL || 'wss://she-be-rhe9.onrender.com';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
