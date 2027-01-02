import type * as Storage from '../src/secureSessionStorage'

const mockDisk = new Map<string, string>()
const mockKeychain = { key: null as string | null, loads: 0, isLocked: false }

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async (name: string) => mockDisk.get(name) ?? null,
  setItem: async (name: string, value: string) => void mockDisk.set(name, value),
  removeItem: async (name: string) => void mockDisk.delete(name),
}))
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => {
    mockKeychain.loads += 1
    if (mockKeychain.isLocked) throw new Error('locked')
    return mockKeychain.key
  },
  setItemAsync: async (_name: string, value: string) => void (mockKeychain.key = value),
}))
jest.mock('expo-crypto', () => {
  const makeKey = (id: string) => ({ id, encoded: async () => id })
  let made = 0
  return {
    AESEncryptionKey: {
      generate: async () => makeKey(`key${(made += 1)}`),
      import: async (id: string) => makeKey(id),
    },
    AESSealedData: { fromCombined: (text: string) => text },
    aesEncryptAsync: async (bytes: Uint8Array, key: { id: string }) => ({
      combined: async () => `${key.id}:${[...bytes].join(',')}`,
    }),
    aesDecryptAsync: async (sealed: string, key: { id: string }) => {
      const [id, bytes] = sealed.split(':')
      if (id !== key.id) throw new Error('wrong key')
      return new Uint8Array(bytes.split(',').map(Number))
    },
  }
})

/** The module keeps the key in memory, so a fresh copy stands for a new start of the app. */
function startApp() {
  let storage!: typeof Storage.secureSessionStorage
  jest.isolateModules(() => {
    storage = jest.requireActual<typeof Storage>('../src/secureSessionStorage').secureSessionStorage
  })
  return storage
}

beforeEach(() => {
  mockDisk.clear()
  Object.assign(mockKeychain, { key: null, loads: 0, isLocked: false })
})

it('reads the session back after a restart and never stores it readable', async () => {
  await startApp().setItem('session', '토큰')
  expect(mockDisk.get('session')).not.toContain('토큰')
  await expect(startApp().getItem('session')).resolves.toBe('토큰')
})

it('creates one key for calls that run at the same time', async () => {
  const storage = startApp()
  await Promise.all([storage.setItem('a', '1'), storage.setItem('b', '2')])
  expect(mockKeychain.loads).toBe(1)
  await expect(Promise.all([storage.getItem('a'), storage.getItem('b')])).resolves.toEqual(['1', '2'])
})

it('keeps the session when the keychain is locked and reads it on the next try', async () => {
  await startApp().setItem('session', 'token')
  const storage = startApp()
  mockKeychain.isLocked = true
  await expect(storage.getItem('session')).rejects.toThrow('locked')
  mockKeychain.isLocked = false
  await expect(storage.getItem('session')).resolves.toBe('token')
})

it('removes a session it cannot decrypt', async () => {
  await startApp().setItem('session', 'token')
  mockKeychain.key = 'key of another device'
  await expect(startApp().getItem('session')).resolves.toBeNull()
  expect(mockDisk.has('session')).toBe(false)
})
