import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function registerForPush(userId: string): Promise<{ token: string | null; error: string | null }> {
  try {
    if (!Device.isDevice) return { token: null, error: 'Notifications need a physical Android phone.' };
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('messages', {
      name: 'Messages', importance: Notifications.AndroidImportance.HIGH,
    });
    const existing = await Notifications.getPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return { token: null, error: 'Notification permission was not granted. Enable it in Android app settings.' };
    const projectId = Constants.expoConfig?.extra?.eas?.projectId as string | undefined;
    if (!projectId) return { token: null, error: 'Expo project ID is missing from this build.' };
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const { error } = await supabase.from('device_tokens').upsert({ user_id: userId, token, updated_at: new Date().toISOString() });
    if (error) return { token: null, error: `Could not register this device: ${error.message}` };
    return { token, error: null };
  } catch (error) {
    return { token: null, error: error instanceof Error ? error.message : 'Could not register notifications.' };
  }
}
export async function unregisterPush(userId: string, token: string | null) {
  if (!token) return;
  await supabase.from('device_tokens').delete().eq('user_id', userId).eq('token', token);
}
