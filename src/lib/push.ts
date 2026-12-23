import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false,
  }),
});

/** Registers this device for Expo push (free). Returns the token or null if unsupported/denied.
 *  Push requires a development/production build (not Expo Go) and an EAS projectId in app.json. */
export async function registerForPush(userId: string): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('messages', {
        name: 'Messages', importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await supabase.from('device_tokens').upsert({ user_id: userId, token, updated_at: new Date().toISOString() });
    return token;
  } catch {
    return null;
  }
}

export async function unregisterPush(userId: string, token: string | null) {
  if (!token) return;
  await supabase.from('device_tokens').delete().eq('user_id', userId).eq('token', token);
}
