import AsyncStorage from '@react-native-async-storage/async-storage';
const KEY = 'antalks.local.names';
export async function getLocalNames(): Promise<Record<string, string>> {
  try { return JSON.parse((await AsyncStorage.getItem(KEY)) || '{}') as Record<string, string>; } catch { return {}; }
}
export async function setLocalName(userId: string, name: string): Promise<void> {
  const names = await getLocalNames();
  if (name.trim()) names[userId] = name.trim(); else delete names[userId];
  await AsyncStorage.setItem(KEY, JSON.stringify(names));
}
