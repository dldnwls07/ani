import AsyncStorage from '@react-native-async-storage/async-storage'
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto'
import * as SecureStore from 'expo-secure-store'

const KEY_NAME = 'session-encryption-key'
const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
}

async function loadKey(): Promise<AESEncryptionKey> {
  const stored = await SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS)
  if (stored) return AESEncryptionKey.import(stored, 'base64')
  const key = await AESEncryptionKey.generate()
  await SecureStore.setItemAsync(KEY_NAME, await key.encoded('base64'), KEY_OPTIONS)
  return key
}

let keyPromise: Promise<AESEncryptionKey> | null = null

/** Shared so parallel first calls cannot create two keys; a failed load is retried next time. */
function getKey(): Promise<AESEncryptionKey> {
  keyPromise ??= loadKey().catch((error: unknown) => {
    keyPromise = null
    throw error
  })
  return keyPromise
}

/**
 * Keeps the Supabase session encrypted at rest. The key lives in the Keychain/Keystore; the
 * session itself is stored outside it because it can exceed the size the Keychain accepts.
 */
export const secureSessionStorage = {
  async getItem(name: string): Promise<string | null> {
    const stored = await AsyncStorage.getItem(name)
    if (stored === null) return null
    const key = await getKey()
    try {
      const bytes = await aesDecryptAsync(AESSealedData.fromCombined(stored), key)
      return new TextDecoder().decode(bytes)
    } catch {
      // Unreadable data, for example restored to a device without the key: sign in again.
      await AsyncStorage.removeItem(name)
      return null
    }
  },

  async setItem(name: string, value: string): Promise<void> {
    const sealed = await aesEncryptAsync(new TextEncoder().encode(value), await getKey())
    await AsyncStorage.setItem(name, await sealed.combined('base64'))
  },

  removeItem: (name: string): Promise<void> => AsyncStorage.removeItem(name),
}
