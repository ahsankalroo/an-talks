import * as SecureStore from 'expo-secure-store';

// SecureStore (Android Keystore / iOS Keychain) caps values at ~2KB; a Supabase session is larger,
// so we split it into chunks. Used as the Supabase auth `storage` adapter.
const CHUNK = 1800;

const countKey = (k: string) => `${k}.n`;
const chunkKey = (k: string, i: number) => `${k}.${i}`;

export const secureStorage = {
  async getItem(key: string): Promise<string | null> {
    const n = await SecureStore.getItemAsync(countKey(key));
    if (!n) return null;
    const parts: string[] = [];
    for (let i = 0; i < Number(n); i++) {
      const p = await SecureStore.getItemAsync(chunkKey(key, i));
      if (p == null) return null; // corrupted, treat as signed out
      parts.push(p);
    }
    return parts.join('');
  },
  async setItem(key: string, value: string): Promise<void> {
    await this.removeItem(key);
    const n = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < n; i++) {
      await SecureStore.setItemAsync(chunkKey(key, i), value.slice(i * CHUNK, (i + 1) * CHUNK));
    }
    await SecureStore.setItemAsync(countKey(key), String(n));
  },
  async removeItem(key: string): Promise<void> {
    const n = await SecureStore.getItemAsync(countKey(key));
    if (n) {
      for (let i = 0; i < Number(n); i++) await SecureStore.deleteItemAsync(chunkKey(key, i));
    }
    await SecureStore.deleteItemAsync(countKey(key));
  },
};
