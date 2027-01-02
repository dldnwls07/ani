import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = path.resolve(__dirname, '..', '..')

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return []
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      out.push(...listFiles(full))
    } else {
      out.push(path.relative(ROOT, full))
    }
  }
  return out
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
    ]) {
      expect(fs.existsSync(path.join(ROOT, forbidden))).toBe(false)
    }
  })
})
