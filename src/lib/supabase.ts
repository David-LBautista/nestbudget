import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const memoryStorage = new Map<string, string>();
let rememberSession = true;

export function setRememberMe(value: boolean) {
  rememberSession = value;
}

async function readStoredAuthValue(key: string) {
  const inMemory = memoryStorage.get(key);
  if (inMemory) {
    try {
      JSON.parse(inMemory);
      return inMemory;
    } catch {
      memoryStorage.delete(key);
      await AsyncStorage.removeItem(key);
      return null;
    }
  }

  const stored = await AsyncStorage.getItem(key);
  if (!stored) return null;

  try {
    JSON.parse(stored);
    return stored;
  } catch {
    await AsyncStorage.removeItem(key);
    return null;
  }
}

const authStorage = {
  getItem: readStoredAuthValue,
  setItem: async (key: string, value: string) => {
    if (rememberSession) {
      memoryStorage.delete(key);
      await AsyncStorage.setItem(key, value);
    } else {
      memoryStorage.set(key, value);
      await AsyncStorage.removeItem(key);
    }
  },
  removeItem: async (key: string) => {
    memoryStorage.delete(key);
    await AsyncStorage.removeItem(key);
  },
};

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    ...(Platform.OS !== 'web' ? { storage: authStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Keep token refreshes active only while the native app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
