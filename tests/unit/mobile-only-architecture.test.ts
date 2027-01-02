import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..', '..')

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.DS_Store') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listFiles(full))
    } else {
      out.push(path.relative(ROOT, full))
    }
  }
  return out
}

function readJson<T>(relativePath: string): T {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8')) as T
}

describe('Mobile-only architecture guardrails', () => {
  it('keeps app/ strictly limited to API route handlers (no web pages or layouts)', () => {
    const appFiles = listFiles(path.join(ROOT, 'app'))
    expect(appFiles.length).toBeGreaterThan(0)
    for (const file of appFiles) {
      expect(file.startsWith(`app${path.sep}api${path.sep}`)).toBe(true)
      expect(file.endsWith(`${path.sep}route.ts`)).toBe(true)
    }
  })

  it('does not contain legacy web UI directories, configs, or router hooks', () => {
    for (const forbidden of [
      'components',
      'tailwind.config.ts',
      'tailwind.config.js',
      'postcss.config.js',
      'postcss.config.mjs',
      'hooks/useSessionSync.ts',
      'mobile/assets/favicon.png',
    ]) {
      expect(fs.existsSync(path.join(ROOT, forbidden))).toBe(false)
    }
  })

  it('keeps Expo config and package manifests free of web UI targets and dependencies', () => {
    const rootPkg = readJson<{
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }>('package.json')
    const rootDeps = { ...rootPkg.dependencies, ...rootPkg.devDependencies }
    for (const dep of ['tailwindcss', 'postcss', 'autoprefixer', 'framer-motion', 'lucide-react']) {
      expect(rootDeps[dep]).toBeUndefined()
    }

    const mobilePkg = readJson<{
      scripts?: Record<string, string>
      dependencies?: Record<string, string>
      devDependencies?: Record<string, string>
    }>('mobile/package.json')
    const mobileDeps = { ...mobilePkg.dependencies, ...mobilePkg.devDependencies }
    expect(mobilePkg.scripts?.web).toBeUndefined()
    expect(mobileDeps['react-native-web']).toBeUndefined()
    expect(mobileDeps['react-dom']).toBeUndefined()

    const appJson = readJson<{ expo?: Record<string, unknown> }>('mobile/app.json')
    expect(appJson.expo?.web).toBeUndefined()
  })

  // Without these packages Android silently ignores the setting and follows the phone's dark mode.
  it('keeps the light appearance on Android phones in dark mode', () => {
    const { expo } = readJson<{ expo: { userInterfaceStyle?: string; plugins: unknown[] } }>('mobile/app.json')
    const { dependencies } = readJson<{ dependencies: Record<string, string> }>('mobile/package.json')
    expect(expo.userInterfaceStyle).toBe('light')
    expect(dependencies).toHaveProperty('expo-system-ui')
    expect(expo.plugins).toContainEqual(['expo-navigation-bar', { style: 'dark', enforceContrast: false }])
  })

  // A placeholder looks like a filled-in value and disappears while typing (docs/ux-principles.md).
  it('uses placeholders only for examples', () => {
    const allowed = [/^예: /, /^상대방에게 보일 이름$/]
    const found = listFiles(path.join(ROOT, 'mobile/src'))
      .filter((file) => file.endsWith('.tsx'))
      .flatMap((file) => [...fs.readFileSync(path.join(ROOT, file), 'utf8').matchAll(/placeholder="([^"]*)"/g)])
      .map(([, text]) => text)
    expect(found.length).toBeGreaterThan(0)
    expect(found.filter((text) => !allowed.some((pattern) => pattern.test(text)))).toEqual([])
  })

  it('keeps app source code free of pictographic emojis', () => {
    const emojiPattern = /(?![©®™])\p{Extended_Pictographic}/u
    const dirs = ['mobile/src', 'hooks', 'domain', 'application', 'infrastructure', 'app']
    const hits = dirs
      .flatMap((dir) => listFiles(path.join(ROOT, dir)))
      .filter((file) => file.endsWith('.ts') || file.endsWith('.tsx'))
      .flatMap((file) =>
        fs
          .readFileSync(path.join(ROOT, file), 'utf8')
          .split(/\r?\n/)
          .flatMap((line, index) => (emojiPattern.test(line) ? [`${file}:${index + 1}`] : []))
      )
    expect(hits).toEqual([])
  })
})
